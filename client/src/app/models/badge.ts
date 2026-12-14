export interface Badge {
  key: string;
  name: string;
  icon: string; // which pixel art to draw
  tiered: boolean;
  tier: number; // 0 = not earned yet; 1-4 = bronze, silver, gold, prismatic (or 1 = earned, untiered)
  tierName: string | null;
  earnedAt: string | null;
  description: string; // what earned it, or what earns it
  next: { goal: string; value: number; target: number } | null; // the next tier, if there is one
  unseen?: boolean; // only on your own badges
}
