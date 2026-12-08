export interface PlantPhoto {
  id: string;
  dataUrl: string;
  createdAt: string;
  note?: string;
}

export interface DiagnosisCause {
  titleMk: string;
  likelihoodPercent: number;
  checkFirstMk: string;
  actionStepMk: string;
}

export interface Diagnosis {
  id: string;
  createdAt: string;
  causes: DiagnosisCause[];
}

export interface Schedules {
  /** Основен интервал (надвор од зима). */
  wateringDays: number;
  /** Зимски интервал, ако е познат од водичот за нега. */
  wateringDaysWinter?: number;
  /** null = растението мрази мокри лисја (сукуленти, мушкатли...) */
  mistingDays: number | null;
  fertilizingDays: number;
  rotatingDays: number;
}

export interface QuickBadgesMk {
  waterLevel: string;
  lightLevel: string;
  humidityLevel: string;
  difficulty: string;
}

export interface CareGuideMk {
  wateringDetail: string;
  /** Ново од /care-guide — стари зачувани растенија го немаат. */
  seasonalNote?: string;
  lightAndSpot: string;
  humidityAndLeaves: string;
  feedingAndSoil: string;
  pruningAndCare: string;
  commonMistake: string;
  /** null = безбедно за деца и миленици */
  toxicityWarning: string | null;
}

export type TaskKind = "water" | "mist" | "fertilize" | "rotate";

export interface NotificationSettings {
  /** Стандардно исклучено — нотификации само по изричена дозвола. */
  enabled: boolean;
  /** "08:30" | "10:00" | "18:00" */
  time: string;
}

export interface Plant {
  id: string;
  nickname: string;
  commonNameMk: string;
  latinName: string;
  shortSummaryMk: string;
  schedules: Schedules;
  /** ISO датуми (YYYY-MM-DD) */
  nextWaterDate: string;
  nextMistDate: string | null;
  nextFertilizeDate: string;
  nextRotateDate: string;
  quickBadgesMk: QuickBadgesMk;
  careGuideMk: CareGuideMk;
  photos: PlantPhoto[];
  diagnoses: Diagnosis[];
}

/** Кандидат од POST /identify — само идентификација, без водич за нега. */
export interface IdentifyCandidate {
  commonNameMk: string;
  latinName: string;
  confidence: number;
  /** 2-3 кратки визуелни црти за да се спореди кандидатот со растението. */
  visualCluesMk: string[];
  shortSummaryMk: string;
}

/** Одговор од POST /care-guide — темелен водич за едно потврдено растение. */
export interface CareGuideResponse {
  commonNameMk: string;
  latinName: string;
  shortSummaryMk: string;
  schedules: {
    /** Активен интервал — соодветен на тековната сезона (серверски пресметан). */
    wateringDays: number;
    wateringDaysSummer?: number;
    wateringDaysWinter?: number;
    /** null = растението мрази мокри лисја */
    mistingDays: number | null;
    fertilizingDays: number;
    rotatingDays: number;
  };
  quickBadgesMk: QuickBadgesMk;
  careGuideMk: {
    wateringDetail: string;
    seasonalNote?: string;
    lightAndSpot: string;
    humidityAndLeaves: string;
    feedingAndSoil: string;
    pruningAndPropagation?: string;
    /** Старо поле — за компатибилност ако серверот уште го враќа. */
    pruningAndCare?: string;
    commonMistake: string;
    toxicityWarning: string | null;
  };
}
