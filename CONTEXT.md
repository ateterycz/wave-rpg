# Wave RPG

A wave-survival RPG: a character fights numbered waves of enemies, growing within a single run via levels and items, with accounts and a leaderboard outliving runs.

## Language

### Playthrough

**Run**:
A single self-contained playthrough from wave 1 until death. Every run starts from the same baseline (level 1, no items, no money); nothing about the character carries between runs.
_Avoid_: game, session, playthrough

**Wave**:
A numbered batch of enemies. A wave is cleared when every enemy in it has been spawned and destroyed; the next wave begins only when the player chooses to start it. A run's leaderboard score is its highest wave cleared — dying partway through a wave earns nothing for that wave.
_Avoid_: round, level (reserved for character level)

**Save**:
A suspended run, captured automatically whenever the shop is entered. One per account; starting the next wave consumes it, so a wave already underway can never be retried.
_Avoid_: checkpoint, snapshot

### Character

**Job**:
The character preset chosen for a run: starting stats, attribute growth per level, and the attacks available.
_Avoid_: class, preset, character type

**Attribute**:
One of the three core character values — Strength, Agility, Intelligence — gained on level-up at the job's rate. Attributes drive stats; they are never used directly in combat math.
_Avoid_: stat (reserved), ability score

**Stat**:
A derived combat number (damage, max HP, speed, turn rate, fire rate, bullet range, pierce) computed from job base values, attributes, and held items.
_Avoid_: attribute (reserved)

**Level**:
The character's growth rank within a run, raised by accumulating XP; each level grants attributes per the job.

**Attack**:
A combat action a job can perform (v1: shooting bullets). One of possibly several; each has its own cooldown.
_Avoid_: ability, skill, weapon

### Economy

**Money**:
The currency earned by destroying enemies and spent in the shop. Displayed as `$`.
_Avoid_: gold, cash, credits

**Item**:
A purchasable object that modifies stats and/or attributes passively while held in the inventory.
_Avoid_: equipment, gear, upgrade

**Inventory**:
A finite container of positional slots holding items. The character's bag and the shop's stock are both inventories; buying and selling move items between them, and items can be freely rearranged within one. Arrangement never affects gameplay.
_Avoid_: bag (informal for the character's inventory), stash

**Shop**:
The between-wave market where items are bought and sold with Money. Its stock is an inventory.
_Avoid_: store, market, meta shop (a different thing)

### Meta-progression (account-scoped, outside runs)

**Achievement**:
A named one-time feat recorded on the account (e.g. reach wave 10, kill 50 tanks). Completing one grants Shards, and specific achievements unlock jobs or mutators.
_Avoid_: milestone, trophy

**Shards**:
The account-scoped currency spent in the meta shop. Earned at run end at roughly a tenth of the highest wave cleared, plus one-time achievement bonuses. Never usable in the wave shop.
_Avoid_: meta-currency (descriptive only), money (reserved for the run currency)

**Meta Shop**:
The account-level store where Shards buy appearance items and starting items. It never sells raw stat bonuses — meta power reaches a run only through items that occupy inventory slots.
_Avoid_: shop (reserved for the between-wave market)

**Meta Inventory**:
The account-scoped, tabbed container holding meta shop purchases (Appearance / Starting Items). It exists outside runs and survives them.
_Avoid_: inventory (reserved for run-scoped containers), stash

**Starting Item**:
A meta shop purchase that permanently unlocks an item for run starts: any owned subset can be chosen when starting a run, and chosen ones occupy the character's normal inventory slots.
_Avoid_: loadout item

**Appearance**:
A meta shop purchase that changes how the character looks. Never affects gameplay.
_Avoid_: skin, cosmetic (informal)

**Mutator**:
An achievement-unlocked toggle chosen before a run that alters that run's rules or mechanics. Any combination of unlocked mutators may be active together; a run with any mutator active never submits a leaderboard score.
_Avoid_: modifier, mode
