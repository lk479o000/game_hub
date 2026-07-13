import { AudioSource, AudioClip, resources, Node } from 'cc'

export class AudioManager {
  private bgmSource: AudioSource | null = null
  private sfxSource: AudioSource | null = null
  private currentBgm: string | null = null
  private bgmEnabled = true
  private sfxEnabled = true
  private clipCache: Map<string, AudioClip> = new Map()

  init(root: Node) {
    const bgmNode = new Node('BgmAudio')
    root.addChild(bgmNode)
    this.bgmSource = bgmNode.addComponent(AudioSource)
    this.bgmSource.loop = true
    this.bgmSource.volume = 0.5

    const sfxNode = new Node('SfxAudio')
    root.addChild(sfxNode)
    this.sfxSource = sfxNode.addComponent(AudioSource)
    this.sfxSource.loop = false
    this.sfxSource.volume = 0.8
  }

  playBgm(key: string) {
    if (!this.bgmEnabled || !this.bgmSource) return
    if (key === this.currentBgm) return
    this.stopBgm()
    this.currentBgm = key
    const path = `audio/bgm/${key}`
    const cached = this.clipCache.get(path)
    if (cached) {
      this.bgmSource.clip = cached
      this.bgmSource.play()
      return
    }
    resources.load(path, AudioClip, (err, clip) => {
      if (err || !clip) return
      this.clipCache.set(path, clip)
      if (this.currentBgm === key && this.bgmSource) {
        this.bgmSource.clip = clip
        this.bgmSource.play()
      }
    })
  }

  stopBgm() {
    if (this.bgmSource) {
      this.bgmSource.stop()
    }
    this.currentBgm = null
  }

  playSfx(name: string) {
    if (!this.sfxEnabled || !this.sfxSource) return
    const path = `audio/sfx/${name}`
    const cached = this.clipCache.get(path)
    if (cached) {
      this.sfxSource.playOneShot(cached, this.sfxSource.volume)
      return
    }
    resources.load(path, AudioClip, (err, clip) => {
      if (err || !clip) return
      this.clipCache.set(path, clip)
      if (this.sfxEnabled && this.sfxSource) {
        this.sfxSource.playOneShot(clip, this.sfxSource.volume)
      }
    })
  }

  setBgmEnabled(enabled: boolean) {
    this.bgmEnabled = enabled
    if (!enabled) this.stopBgm()
  }

  isBgmEnabled(): boolean { return this.bgmEnabled }

  setBgmVolume(v: number) {
    if (this.bgmSource) this.bgmSource.volume = Math.max(0, Math.min(1, v))
  }

  getBgmVolume(): number { return this.bgmSource?.volume ?? 0.5 }

  setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled
  }

  isSfxEnabled(): boolean { return this.sfxEnabled }

  setSfxVolume(v: number) {
    if (this.sfxSource) this.sfxSource.volume = Math.max(0, Math.min(1, v))
  }

  getSfxVolume(): number { return this.sfxSource?.volume ?? 0.8 }

  destroy() {
    this.stopBgm()
    this.bgmSource = null
    this.sfxSource = null
    this.clipCache.clear()
  }
}
