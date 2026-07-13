import { Node } from 'cc'

export interface SafeAreaInsets {
  top: number
  bottom: number
  left: number
  right: number
}

export interface SystemInfo {
  screenWidth: number
  screenHeight: number
  safeArea: { top: number; bottom: number }
  safeAreaInsets: SafeAreaInsets
  platform: string
  sdkVersion: string
}

export interface RankEntry {
  rank: number
  nickname: string
  score: number
}

export interface PlatformAdapter {
  platform: 'wechat' | 'douyin' | 'alipay' | 'app'

  login(): Promise<{ openid: string; token: string }>
  pay(productId: string): Promise<boolean>
  showRewardAd(callback: (rewarded: boolean) => void): void
  showBannerAd(): void
  hideBannerAd(): void
  saveCloud(data: any): Promise<void>
  loadCloud(): Promise<any | null>
  getFriendRank(): Promise<RankEntry[]>
  getSystemInfo(): SystemInfo
  submitDailyScore(score: number): Promise<void>
  getDailyLeaderboard(): Promise<RankEntry[]>
}

export function applySafeArea(node: Node, insets: SafeAreaInsets) {
  node.setPosition(
    node.position.x + (insets.left - insets.right) / 2,
    node.position.y + (insets.bottom - insets.top) / 2,
  )
}
