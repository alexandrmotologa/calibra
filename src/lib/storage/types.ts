import { z } from "zod";

export const COMPETENCY_NAMES = [
  "Execution",
  "System Design",
  "Cross-Team Impact",
  "Mentorship",
  "Reliability",
] as const;

export const CompetencyNameSchema = z.enum(COMPETENCY_NAMES);
export type CompetencyName = z.infer<typeof CompetencyNameSchema>;

export const ROLE_LEVELS = ["L3", "L4", "L5", "L6"] as const;
export const RoleLevelSchema = z.enum(ROLE_LEVELS);
export type RoleLevel = z.infer<typeof RoleLevelSchema>;

export const OrdinalRatingSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);
export type OrdinalRating = z.infer<typeof OrdinalRatingSchema>;

export const RATING_LABELS: Record<OrdinalRating, string> = {
  1: "Below",
  2: "Meets",
  3: "Exceeds",
  4: "Redefines",
};

export const PacketStatusSchema = z.enum([
  "NEEDS_EVIDENCE_REWRITE",
  "READY_FOR_CALIBRATION",
  "LOCKED",
]);
export type PacketStatus = z.infer<typeof PacketStatusSchema>;

export const BiasCategorySchema = z.enum([
  "TRAIT_LABEL",
  "ABSOLUTE_GENERALIZATION",
  "VAGUENESS_PHRASE",
]);
export type BiasCategory = z.infer<typeof BiasCategorySchema>;

export const BiasFlagSchema = z.object({
  id: z.string().min(1),
  claimId: z.string().min(1),
  category: BiasCategorySchema,
  matchedPhrase: z.string().min(1),
  startIndex: z.number().int().min(0),
  endIndex: z.number().int().min(0),
  severity: z.enum(["high", "medium"]),
  reason: z.string().min(1),
  suggestedRewrite: z.string().min(1),
});
export type BiasFlag = z.infer<typeof BiasFlagSchema>;

export const CompetencyClaimSchema = z.object({
  id: z.string().min(1),
  competency: CompetencyNameSchema,
  narrative: z.string().min(1).max(2000),
  evidenceQuote: z.string().max(1200),
  evidenceDate: z.string().max(40),
  sourceLabel: z.string().max(80),
  verified: z.boolean(),
  dateAnchored: z.boolean(),
  matchStart: z.number().int().min(0).nullable(),
  matchEnd: z.number().int().min(0).nullable(),
  ratingSignal: OrdinalRatingSchema,
});
export type CompetencyClaim = z.infer<typeof CompetencyClaimSchema>;

export const EmployeePacketSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  roleTitle: z.string().min(1).max(120),
  department: z.string().min(1).max(80),
  currentLevel: RoleLevelSchema,
  targetLevel: RoleLevelSchema,
  managerId: z.string().min(1),
  baseSalaryEur: z.number().positive().max(2_000_000),
  proposedRating: OrdinalRatingSchema,
  finalRating: OrdinalRatingSchema,
  promotionProposed: z.boolean(),
  packetStatus: PacketStatusSchema,
  lockedBy: z.string().nullable(),
  lockedAt: z.string().nullable(),
  submittedBy: z.string().nullable(),
  submittedAt: z.string().nullable(),
  rawEvidenceText: z.string().max(25_000),
  managerSummary: z.string().max(8_000),
  claims: z.array(CompetencyClaimSchema).max(25),
});
export type EmployeePacket = z.infer<typeof EmployeePacketSchema>;

export const ManagerProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  department: z.string().min(1).max(80),
  title: z.string().min(1).max(120),
});
export type ManagerProfile = z.infer<typeof ManagerProfileSchema>;

export const CompetencyLadderSchema = z.object({
  level: RoleLevelSchema,
  title: z.string().min(1).max(120),
  expectations: z.record(CompetencyNameSchema, z.string().min(1).max(600)),
});
export type CompetencyLadder = z.infer<typeof CompetencyLadderSchema>;

export const BiasLexiconRuleSchema = z.object({
  id: z.string().min(1),
  phrase: z.string().min(2).max(80),
  category: BiasCategorySchema,
  severity: z.enum(["high", "medium"]),
  requiresDateOrIncident: z.boolean(),
  replacementHint: z.string().min(1).max(300),
});
export type BiasLexiconRule = z.infer<typeof BiasLexiconRuleSchema>;

export const CalibrationPolicySchema = z.object({
  targetDistribution: z
    .tuple([
      z.number().min(0).max(100),
      z.number().min(0).max(100),
      z.number().min(0).max(100),
      z.number().min(0).max(100),
    ])
    .refine(
      (dist) => Math.abs(dist.reduce((acc, v) => acc + v, 0) - 100) < 0.05,
      { message: "Target rating distribution must sum to 100%." }
    ),
  zScoreThreshold: z.number().min(0.5).max(3.5),
  minTeamSampleSize: z.number().int().min(2).max(20),
  minSpecificityDensity: z.number().min(30).max(100),
  meritPoolPct: z.number().min(0).max(25),
  minPromoRaisePct: z.number().min(0).max(50),
  tierMultipliers: z.tuple([
    z.number().min(0).max(5),
    z.number().min(0).max(5),
    z.number().min(0).max(5),
    z.number().min(0).max(5),
  ]),
});
export type CalibrationPolicy = z.infer<typeof CalibrationPolicySchema>;

export const AuditEventSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string().min(1),
  actor: z.enum(["autopilot", "manager", "committee", "people_ops"]),
  actorName: z.string().min(1).max(120),
  workflow: z.enum(["intake", "packets", "calibration", "frameworks", "outbox"]),
  summary: z.string().min(1).max(500),
});
export type AuditEvent = z.infer<typeof AuditEventSchema>;

export const OutboxMessageSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string().min(1),
  channel: z.enum(["committee_slack", "hris_sync", "webhook"]),
  recipient: z.string().min(1).max(200),
  subject: z.string().min(1).max(200),
  bodyPreview: z.string().min(1).max(1000),
  payloadJson: z.record(z.unknown()),
  deliveryStatus: z.enum(["queued", "delivered", "blocked", "failed"]),
  workflow: z.string().min(1).max(80),
});
export type OutboxMessage = z.infer<typeof OutboxMessageSchema>;

export const CalibraStateSchema = z.object({
  version: z.number().int().min(1),
  cycleName: z.string().min(1).max(120),
  selectedEmployeeId: z.string().min(1),
  policy: CalibrationPolicySchema,
  ladders: z.array(CompetencyLadderSchema).min(1).max(10),
  biasLexicon: z.array(BiasLexiconRuleSchema).max(200),
  managers: z.array(ManagerProfileSchema).min(1).max(50),
  employees: z.array(EmployeePacketSchema).min(1).max(250),
  auditLog: z.array(AuditEventSchema).max(100),
  outbox: z.array(OutboxMessageSchema).max(100),
});
export type CalibraState = z.infer<typeof CalibraStateSchema>;
