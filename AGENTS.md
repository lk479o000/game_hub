# Game Hub — Agent Conventions

## Project: hero-surge-game-client (Cocos Creator 3.8.8)

### 文档
中文完整开发文档在 `hero-surge-game-client/docs/开发手册.md`。

### Architecture
- **Entry**: `GameEntry` → `GameContext` (singleton, owns all systems) → `GameLoop` → `StageSystem.update`
- **Systems**: `InputSystem`, `HeroController`, `BulletManager`, `EnemyManager`, `CollisionManager`, `SpawnManager`, `DropManager`, `StageSystem`, `HitSystem`, `RewardManager`, `MissionTracker`
- **Visual effects**: separate files in `assets/scripts/effects/`, auto-mounted by `GameEntry`
- **UI**: `HUD`, `WaveAnnouncement`, `ItemUnlockToast`, `HomeScene`, `ResultScene`, `WeaponSelectPanel` — all in `assets/scripts/ui/`
- **Config**: all game parameters in `assets/config/` (GameConfig, EnemyConfig, StageConfig, MilestoneConfig, ItemConfig, HeroConfig, WeaponConfig, CompanionConfig, HeroTalentConfig, DailyMissionConfig)

### Multi-Weapon System
- `WeaponConfig.ts` defines 6 weapon types, `HeroState.weaponSlots[2]` with independent per-weapon cooldowns
- `shootWeapon(slotIndex, weapon)` merges weapon base stats with global passive upgrades
- `WeaponSelectPanel` shows when both slots are full and a new weapon is acquired
- Weapons drop from WaveShop and milestones (1000/4000/13000/21000/42000 hits)

### Sprite Asset Rules
- Path: `assets/resources/sprites/atlas/{category}/{filename}` → `resources.load('sprites/atlas/{category}/{filename}', SpriteFrame, cb)`
- No UUID hardcoding; always use `resources.load` by path
- Animation frames: `{base}_{state}_{NN}.png` with NN = 01/02/03/04 zero-padded
- `PlaceholderFactory` fallback for when sprite fails to load (creates colored blocks)

### Build / Verify
- TypeScript check: `npx tsc --noEmit` from project root
- Only tsconfig deprecation warning is expected (`moduleResolution=node10`)
