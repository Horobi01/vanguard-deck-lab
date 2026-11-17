export type Difficulty = "easy" | "medium" | "hard";

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: "Facile",
  medium: "Media",
  hard: "Difficile",
};

export type VersionRow = {
  id: string;
  versionNumber: number;
  isActive: boolean;
  locked: boolean;
  matchCount: number;
};

export type MatchupRow = {
  id: string;
  archetypeName: string;
  representativeVanguard: string | null;
  opponentNation: string | null;
  difficulty: Difficulty | null;
  strengths: string | null;
  weaknesses: string | null;
  generalStrategy: string | null;
  importantCards: string | null;
  openingHandPriorities: string | null;
  strategyGoingFirst: string | null;
  strategyGoingSecond: string | null;
  generalNotes: string | null;
  personalObservations: string | null;
  testingIdeas: string | null;
  futureVersionChanges: string | null;
  archivedAt: string | null;
};

export type NoteRow = {
  id: string;
  matchId: string;
  body: string;
  createdAt: string;
};