import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorMessage } from '../response/api-response';

export { ErrorCode } from '../response/api-response';

export class BusinessException extends HttpException {
  readonly code: number;

  constructor(code: number, message?: string) {
    const msg = message || ErrorMessage[code] || '业务异常';
    super({ code, message: msg }, HttpStatus.OK);
    this.code = code;
  }

  static from(code: number, message?: string): BusinessException {
    return new BusinessException(code, message);
  }
}

export function throwBiz(code: number, message?: string): never {
  throw new BusinessException(code, message);
}
