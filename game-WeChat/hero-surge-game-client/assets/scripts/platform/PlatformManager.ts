import { Node, find } from 'cc'
import { PlatformAdapter, SafeAreaInsets, SystemInfo, RankEntry } from './PlatformAdapter'
import { WechatAdapter } from './WechatAdapter'

class NoopAdapter implements PlatformAdapter {
  platform = 'app' as const
  async login() { return { openid: '', token: '' } }
  async pay() { return false }
  showRewardAd(callback: (rewarded: boolean) => void) { callback(false) }
  showBannerAd() {}
  hideBannerAd() {}
  async saveCloud() {}
  async loadCloud() { return null }
  async getFriendRank(): Promise<RankEntry[]> { return [] }
  async submitDailyScore() {}
  async getDailyLeaderboard(): Promise<RankEntry[]> { return [] }
  getSystemInfo(): SystemInfo {
    return {
      screenWidth: 0, screenHeight: 0,
      safeArea: { top: 0, bottom: 0 },
      safeAreaInsets: { top: 0, bottom: 0, left: 0, right: 0 },
      platform: 'devtools', sdkVersion: '',
    }
  }
}

export class PlatformManager {
  private static adapter: PlatformAdapter | null = null

  static getAdapter(): PlatformAdapter {
    if (!this.adapter) {
      try {
        if (typeof wx !== 'undefined' && wx.getSystemInfoSync) {
          this.adapter = new WechatAdapter()
        } else {
          this.adapter = new NoopAdapter()
        }
      } catch {
        this.adapter = new NoopAdapter()
      }
    }
    return this.adapter
  }

  static applySafeAreaToCanvas(canvas?: Node | null) {
    const target = canvas ?? find('Canvas')
    if (!target) return
    const adapter = this.getAdapter()
    const insets = adapter.getSystemInfo().safeAreaInsets
    if (insets.top > 0 || insets.bottom > 0) {
      target.setPosition(
        target.position.x,
        target.position.y - (insets.top - insets.bottom) / 2,
      )
    }
  }
}
