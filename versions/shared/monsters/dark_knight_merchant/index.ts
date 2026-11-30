import { defineMonster } from '@/controllers/monsters';

export default defineMonster({
  Numb: 601,
  Name: 'Dark Knight Merchant',
  // Ours: Mu Bardo's merchant in Lost Tower (OpenMU NPC 601), the Death Knight's body (death_knight/index.ts).
  model: { type: 29, scale: 1.3 },
});
