/**
 * Tanther Core - Shared validation errors for typed Core contracts
 * 
 * Translated from Python: tanther/core/errors.py
 */

export interface FieldViolation {
  fieldName: string;
  message: string;
}

export class TantherValidationError extends Error {
  readonly objectName: string;
  readonly violations: readonly FieldViolation[];

  constructor(objectName: string, violations: FieldViolation[]) {
    const details = violations.map((v) => `${v.fieldName}: ${v.message}`).join(", ");
    super(`${objectName} validation failed: ${details}`);
    this.objectName = objectName;
    this.violations = Object.freeze([...violations]);
    this.name = "TantherValidationError";
  }
}

export function raiseIfViolations(objectName: string, violations: FieldViolation[]): void {
  if (violations.length > 0) {
    throw new TantherValidationError(objectName, violations);
  }
}
