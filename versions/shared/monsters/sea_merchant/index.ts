import { defineMonster } from '@/controllers/monsters';

export default defineMonster({
  Numb: 600,
  Name: 'Sea Merchant',
  // Ours: Mu Bardo's merchant in Atlans (OpenMU NPC 600), the Atlans fish-man's body (vepar/index.ts).
  model: { type: 34, scale: 1 },
});
