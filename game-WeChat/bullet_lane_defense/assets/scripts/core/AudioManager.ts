import { _decorator, Component, AudioSource, AudioClip } from 'cc';
import { GameEvents, EventBus } from './EventBus';

const { ccclass, property } = _decorator;

@ccclass('AudioManager')
export class AudioManager extends Component {
    private static _instance: AudioManager;
    public static get instance(): AudioManager { return this._instance; }

    @property(AudioClip)
    bgmClip: AudioClip = null!;

    @property(AudioClip)
    sfxShoot: AudioClip = null!;

    @property(AudioClip)
    sfxHit: AudioClip = null!;

    @property(AudioClip)
    sfxKill: AudioClip = null!;

    @property(AudioClip)
    sfxItemGet: AudioClip = null!;

    @property(AudioClip)
    sfxItemReveal: AudioClip = null!;

    @property(AudioClip)
    sfxWaveStart: AudioClip = null!;

    @property(AudioClip)
    sfxGameOver: AudioClip = null!;

    @property(AudioClip)
    sfxVictory: AudioClip = null!;

    private _bgmSource: AudioSource = null!;
    private _sfxSource: AudioSource = null!;
    private _bgmEnabled: boolean = true;
    private _sfxEnabled: boolean = true;

    public get bgmEnabled(): boolean { return this._bgmEnabled; }
    public get sfxEnabled(): boolean { return this._sfxEnabled; }

    onLoad() {
        if (AudioManager._instance && AudioManager._instance !== this) {
            this.node.destroy();
            return;
        }
        AudioManager._instance = this;

        this._bgmSource = this.node.addComponent(AudioSource);
        this._bgmSource.loop = true;
        this._bgmSource.volume = 0.5;

        this._sfxSource = this.node.addComponent(AudioSource);
        this._sfxSource.loop = false;

        this._registerEvents();
    }

    onDestroy() {
        if (AudioManager._instance === this) {
            AudioManager._instance = null!;
        }
    }

    private _registerEvents() {
        const bus = EventBus.instance;
        bus.on(GameEvents.ENEMY_KILLED, () => this.playSfx(this.sfxKill));
        bus.on(GameEvents.WAVE_START, () => this.playSfx(this.sfxWaveStart));
        bus.on(GameEvents.BUFF_APPLIED, () => this.playSfx(this.sfxItemGet));
        bus.on(GameEvents.MOVING_ITEM_REVEALED, () => this.playSfx(this.sfxItemReveal));
        bus.on(GameEvents.GAME_OVER, () => this.playSfx(this.sfxGameOver));
        bus.on(GameEvents.GAME_WIN, () => this.playSfx(this.sfxVictory));
    }

    public playBgm(): void {
        if (!this._bgmEnabled || !this.bgmClip) return;
        this._bgmSource.clip = this.bgmClip;
        this._bgmSource.play();
    }

    public stopBgm(): void {
        this._bgmSource.stop();
    }

    public playSfx(clip: AudioClip): void {
        if (!this._sfxEnabled || !clip) return;
        this._sfxSource.playOneShot(clip, 1.0);
    }

    public toggleBgm(): void {
        this._bgmEnabled = !this._bgmEnabled;
        if (this._bgmEnabled) {
            this.playBgm();
        } else {
            this._stopBgm();
        }
    }

    public toggleSfx(): void {
        this._sfxEnabled = !this._sfxEnabled;
    }

    private _stopBgm(): void {
        this._bgmSource.stop();
    }
}
