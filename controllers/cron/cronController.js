import { JOB_REGISTRY } from './jobRegistry.js';
import { runWorkUnit } from '../../services/cron/workUnitRunner.js';
import { toLocalYmd } from '../../services/helpers/dateTime.js';
import { SuccessResponseModel, NotFoundResponseModel, ErrorResponseModel } from '../../models/responseModel.js';
import chalk from 'chalk';

/**
 * Corridas manuales de un job. Las corridas programadas las dispara el dispatcher (`/api/cron/dispatch`).
 */
export class CronController {
  /**
   * Ejecuta el job del registro indicado en :jobName, ahora, para todos los usuarios.
   * No pasa por el ledger ni respeta la hora del job, y aun así empuja los push pendientes.
   */
  static async run(req, res) {
    const { jobName } = req.params;
    const job = JOB_REGISTRY[jobName];

    if (!job) {
      const response = new NotFoundResponseModel(`Cron job desconocido: ${jobName}`);
      return res.status(response.status).json(response);
    }

    try {
      console.log(chalk.cyan(`[Cron] Ejecutando ${jobName}...`));
      const now = new Date();
      const unit = { jobName, job, localDate: toLocalYmd(now), now };
      const outcome = await runWorkUnit(unit, { useLedger: false });

      if (outcome.status === 'failed') {
        const response = new ErrorResponseModel(`Error ejecutando cron ${jobName}`, 500);
        return res.status(response.status).json(response);
      }

      const response = new SuccessResponseModel(outcome.result, `Cron ${jobName} ejecutado correctamente`);
      return res.status(response.status).json(response);
    } catch (error) {
      console.error(chalk.red(`[Cron] Error en ${jobName}:`), error);
      const response = new ErrorResponseModel(`Error ejecutando cron ${jobName}`, 500);
      return res.status(response.status).json(response);
    }
  }
}
