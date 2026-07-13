import { PlatformAdapter, SystemInfo, RankEntry } from './PlatformAdapter'

declare const wx: any

export class WechatAdapter implements PlatformAdapter {
  platform = 'wechat' as const
  private bannerAd: any = null
  private adUnitId: string
  private bannerUnitId: string

  constructor(adUnitId?: string, bannerUnitId?: string) {
    this.adUnitId = adUnitId ?? ''
    this.bannerUnitId = bannerUnitId ?? ''
  }

  async login(): Promise<{ openid: string; token: string }> {
    const code = await this.wxLogin()
    const res = await fetch('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    })
    const data = await res.json()
    return { openid: data.openid, token: data.token }
  }

  async pay(productId: string): Promise<boolean> {
    return new Promise((resolve) => {
      wx.requestOrder({
        productId,
        success: () => resolve(true),
        fail: () => resolve(false),
      })
    })
  }

  showRewardAd(callback: (rewarded: boolean) => void): void {
    if (!this.adUnitId) { callback(false); return }
    try {
      const ad = wx.createRewardedVideoAd({ adUnitId: this.adUnitId })
      ad.onClose((res: any) => {
        callback(res?.isEnded ?? false)
      })
      ad.show().catch(() => callback(false))
    } catch {
      callback(false)
    }
  }

  showBannerAd(): void {
    if (!this.bannerUnitId) return
    try {
      if (!this.bannerAd) {
        this.bannerAd = wx.createBannerAd({
          adUnitId: this.bannerUnitId,
          style: { left: 0, top: 0, width: 300, height: 50 },
        })
      }
      this.bannerAd.show().catch(() => {})
    } catch {}
  }

  hideBannerAd(): void {
    try {
      if (this.bannerAd) {
        this.bannerAd.destroy()
        this.bannerAd = null
      }
    } catch {}
  }

  async saveCloud(data: any): Promise<void> {
    return new Promise((resolve, reject) => {
      wx.setUserCloudStorage({
        KVDataList: [{ key: 'save', value: JSON.stringify(data) }],
        success: () => resolve(),
        fail: reject,
      })
    })
  }

  async loadCloud(): Promise<any | null> {
    return new Promise((resolve) => {
      wx.getUserCloudStorage({
        keyList: ['save'],
        success: (res: any) => {
          try {
            const item = res.KVDataList?.find((d: any) => d.key === 'save')
            resolve(item ? JSON.parse(item.value) : null)
          } catch {
            resolve(null)
          }
        },
        fail: () => resolve(null),
      })
    })
  }

  async getFriendRank(): Promise<RankEntry[]> {
    return new Promise((resolve) => {
      wx.getFriendCloudStorage({
        keyList: ['score'],
        success: (res: any) => {
          try {
            const ranks = (res.data ?? []).map((d: any, i: number) => ({
              rank: i + 1,
              nickname: d.nickname ?? '',
              score: JSON.parse(d.KVDataList?.[0]?.value ?? '0'),
            }))
            resolve(ranks)
          } catch {
            resolve([])
          }
        },
        fail: () => resolve([]),
      })
    })
  }

  async submitDailyScore(score: number): Promise<void> {
    return new Promise((resolve, reject) => {
      wx.setUserCloudStorage({
        KVDataList: [{ key: 'daily_score', value: JSON.stringify(score) }],
        success: () => resolve(),
        fail: reject,
      })
    })
  }

  async getDailyLeaderboard(): Promise<RankEntry[]> {
    return new Promise((resolve) => {
      wx.getFriendCloudStorage({
        keyList: ['daily_score'],
        success: (res: any) => {
          try {
            const ranks = (res.data ?? [])
              .map((d: any, i: number) => ({
                rank: i + 1,
                nickname: d.nickname ?? '',
                score: JSON.parse(d.KVDataList?.[0]?.value ?? '0'),
              }))
              .sort((a: RankEntry, b: RankEntry) => b.score - a.score)
              .map((d: RankEntry, i: number) => ({ ...d, rank: i + 1 }))
            resolve(ranks)
          } catch {
            resolve([])
          }
        },
        fail: () => resolve([]),
      })
    })
  }

  getSystemInfo(): SystemInfo {
    const info = wx.getSystemInfoSync()
    return {
      screenWidth: info.screenWidth,
      screenHeight: info.screenHeight,
      safeArea: {
        top: info.safeArea?.top ?? 0,
        bottom: info.screenHeight - (info.safeArea?.bottom ?? info.screenHeight),
      },
      safeAreaInsets: {
        top: info.safeArea?.top ?? 0,
        bottom: info.screenHeight - (info.safeArea?.bottom ?? info.screenHeight),
        left: info.safeArea?.left ?? 0,
        right: info.screenWidth - (info.safeArea?.right ?? info.screenWidth),
      },
      platform: info.platform,
      sdkVersion: info.SDKVersion,
    }
  }

  private wxLogin(): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('wx.login timeout')), 10000)
      wx.login({
        success: (r: any) => { clearTimeout(timer); resolve(r.code) },
        fail: (err: any) => { clearTimeout(timer); reject(err) },
      })
    })
  }
}
