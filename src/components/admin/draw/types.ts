import type { Bracket, CategoryCode, CategoryState, DrawState } from '@/lib/draw';

export type DrawStep = 'checkin' | 'draw' | 'matches' | 'results';

/** How the steps change the saved draw. Every change is saved straight away. */
export interface DrawActions {
  update: (change: (state: DrawState) => DrawState) => void;
  updateCategory: (code: CategoryCode, change: (category: CategoryState) => CategoryState) => void;
  updateBracket: (code: CategoryCode, change: (bracket: Bracket) => Bracket) => void;
}

export interface StepProps {
  state: DrawState;
  code: CategoryCode;
  actions: DrawActions;
  judges: readonly string[];
  goTo: (step: DrawStep) => void;
  /** Switches to another category's tab. */
  openCategory: (code: CategoryCode) => void;
}
