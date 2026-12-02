import mongoose from 'mongoose';

/** Cuánto se conserva el registro de una corrida (el TTL borra el documento pasado este plazo). */
export const JOB_RUN_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Corridas seguidas sin avanzar el cursor que tolera una unidad: al llegar al tope queda `exhausted` (terminal)
 * y el dispatcher deja de reintentarla. Cada lote completado reinicia la cuenta.
 */
export const MAX_UNIT_ATTEMPTS = 3;

/**
 * Registro de corridas del dispatcher: una unidad de trabajo = (job, día ART).
 * El índice único es lo que impide que dos invocaciones procesen la misma unidad a la vez.
 */
const jobRunSchema = new mongoose.Schema(
  {
    job: {
      type: String,
      required: true,
    },
    localDate: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      required: true,
      enum: ['claimed', 'done', 'failed', 'exhausted'],
    },
    claimedAt: {
      type: Date,
      required: true,
    },
    finishedAt: {
      type: Date,
      default: null,
    },
    durationMs: {
      type: Number,
      default: null,
    },
    // Corridas seguidas sin avanzar el cursor (tope: MAX_UNIT_ATTEMPTS)
    attempts: {
      type: Number,
      default: 1,
    },
    // Último usuario cuyo lote terminó: una retomada de la unidad continúa después de este `_id`
    cursor: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

jobRunSchema.index({ job: 1, localDate: 1 }, { unique: true });
jobRunSchema.index({ localDate: 1, status: 1 });
jobRunSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Colección nueva para no chocar con el índice único anterior
const JobRun = mongoose.model('JobRun', jobRunSchema, 'job_runs');
export default JobRun;
