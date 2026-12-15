import Taro from '@tarojs/taro';
import { AD_CONFIG, isPlaceholderAdUnit } from './adConfig';
import { requestMockAd } from './mockAd';
import type { AdResult, AdScene } from './types';

type AnyAd = any;

/**
 * 统一广告适配层。
 *
 * 业务层只调用 AdService，不直接触碰 tt.createXxxAd：
 * - 真实环境走抖音创建广告位 + 校验 isEnded 发奖；
 * - 开发环境 / 无 SDK / 占位广告位时走应用内 Mock，界面明确标注；
 * - 所有失败都返回 unavailable，由业务层降级提示，绝不阻塞游戏主流程。
 */
class AdServiceImpl {
  private rewarded: AnyAd = null;

  private interstitial: AnyAd = null;

  private rewardedPending: Promise<AdResult> | null = null;

  private hasTt(): boolean {
    return typeof tt !== 'undefined' && !!tt;
  }

  isMock(scene: AdScene = 'hint'): boolean {
    if (AD_CONFIG.useMock) return true;
    if (!this.hasTt()) return true;
    if (scene === 'result') {
      return !tt.createInterstitialAd || isPlaceholderAdUnit(AD_CONFIG.interstitialUnitId);
    }
    return !tt.createRewardedVideoAd || isPlaceholderAdUnit(AD_CONFIG.rewardedUnitId);
  }

  /**
   * 进入对局 / 启动时预加载，提高填充率与出广告速度。
   * Mock 环境不做任何真实网络请求。
   */
  preload(): void {
    if (!this.hasTt() || AD_CONFIG.useMock) return;
    if (!this.isMock('hint')) {
      try {
        const ad = this.ensureRewarded();
        if (ad.load) Promise.resolve(ad.load()).catch(() => undefined);
      } catch (err) {
        console.warn('[AdService] rewarded preload failed', err);
      }
    }
    if (!this.isMock('result') && tt.createInterstitialAd) {
      try {
        if (!this.interstitial) {
          this.interstitial = tt.createInterstitialAd({ adUnitId: AD_CONFIG.interstitialUnitId });
        }
        if (this.interstitial.load) {
          Promise.resolve(this.interstitial.load()).catch(() => undefined);
        }
      } catch (err) {
        console.warn('[AdService] interstitial preload failed', err);
      }
    }
  }

  private async mockRewarded(scene: AdScene): Promise<AdResult> {
    console.log('[AdService][mock] rewarded scene=', scene);
    const result = await requestMockAd(scene);
    console.log('[AdService][mock] rewarded result=', result);
    return result;
  }

  private ensureRewarded(): AnyAd {
    if (!this.rewarded) {
      this.rewarded = tt.createRewardedVideoAd({ adUnitId: AD_CONFIG.rewardedUnitId });
    }
    return this.rewarded;
  }

  async showRewarded(scene: AdScene): Promise<AdResult> {
    if (this.isMock(scene)) return this.mockRewarded(scene);
    if (this.rewardedPending) return this.rewardedPending;

    this.rewardedPending = new Promise<AdResult>((resolve) => {
      let settled = false;
      let timer: any = null;
      const ad = this.ensureRewarded();

      const cleanup = () => {
        if (timer) clearTimeout(timer);
        timer = null;
        if (ad.offClose) ad.offClose(onClose);
        if (ad.offError) ad.offError(onError);
      };
      const finish = (result: AdResult) => {
        if (settled) return;
        settled = true;
        cleanup();
        console.log('[AdService] rewarded finish=', result, 'scene=', scene);
        resolve(result);
      };
      const onClose = (data: any) => {
        // 必须完整观看才发奖，不能仅凭关闭事件发奖
        finish(data && data.isEnded ? 'completed' : 'skipped');
      };
      const onError = (err: any) => {
        console.warn('[AdService] rewarded error=', err && (err.errCode || err.errMsg || err));
        finish('unavailable');
      };

      timer = setTimeout(() => finish('unavailable'), AD_CONFIG.rewardedTimeoutMs);
      ad.onClose(onClose);
      ad.onError(onError);

      Promise.resolve(ad.show()).catch(() => {
        Promise.resolve(ad.load())
          .then(() => ad.show())
          .catch(onError);
      });
    }).finally(() => {
      this.rewardedPending = null;
    });

    return this.rewardedPending;
  }

  async showInterstitial(): Promise<boolean> {
    if (this.isMock('result')) {
      console.log('[AdService][mock] interstitial');
      Taro.showToast({ title: '模拟插屏广告（开发环境）', icon: 'none', duration: 1800 });
      return true;
    }
    if (!this.hasTt() || !tt.createInterstitialAd) return false;

    try {
      if (!this.interstitial) {
        this.interstitial = tt.createInterstitialAd({ adUnitId: AD_CONFIG.interstitialUnitId });
      }
      if (this.interstitial.load) {
        await Promise.resolve(this.interstitial.load()).catch(() => undefined);
      }
      await Promise.resolve(this.interstitial.show());
      console.log('[AdService] interstitial shown');
      return true;
    } catch (err) {
      console.warn('[AdService] interstitial error=', err);
      return false;
    }
  }
}

export const AdService = new AdServiceImpl();
