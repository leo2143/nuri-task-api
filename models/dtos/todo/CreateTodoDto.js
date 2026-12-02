import { z } from 'zod';
import { BaseValidationDto } from '../BaseValidationDto.js';
import { dueDateNotPastField, optionalDescriptionField, priorityField, titleField, validateZod } from '../zodHelpers.js';

/**
 * DTO para crear una nueva tarea
 */
export class CreateTodoDto extends BaseValidationDto {
  static schema = z.object({
    title: titleField,
    description: optionalDescriptionField,
    priority: priorityField.optional(),
    dueDate: dueDateNotPastField(),
    GoalId: z.string().nullable().optional(),
  });

  /**
   * @param {Object} data - Datos de la tarea
   */
  constructor(data) {
    super(data);
    this.description = data.description || '';
    this.priority = data.priority || 'medium';
    this.GoalId = data.GoalId || null;
  }

  validate() {
    return validateZod(CreateTodoDto.schema, {
      title: this.title,
      description: this.description,
      priority: this.priority,
      dueDate: this.dueDate,
      GoalId: this.GoalId,
    });
  }

  toPlainObject() {
    const baseData = super.toPlainObject();
    const result = {
      ...baseData,
      description: this.description.trim(),
    };

    if (this.GoalId) {
      result.GoalId = this.GoalId;
    }

    return result;
  }
}
