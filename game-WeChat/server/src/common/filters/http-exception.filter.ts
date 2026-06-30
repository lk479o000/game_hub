import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiResponse, ErrorCode, ErrorMessage } from '../response/api-response';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const traceId = (request.headers['x-trace-id'] as string) || '';

    let code: number = ErrorCode.INTERNAL_ERROR;
    let message = '服务端内部错误';
    let httpStatus = HttpStatus.INTERNAL_SERVER_ERROR;

    if (exception instanceof HttpException) {
      httpStatus = exception.getStatus();
      const resp = exception.getResponse();
      if (typeof resp === 'object' && resp !== null) {
        const r = resp as any;
        code = r.code ?? httpStatus;
        message = r.message ?? exception.message;
      } else {
        code = httpStatus;
        message = typeof resp === 'string' ? resp : exception.message;
      }
    } else if (exception?.code && ErrorMessage[exception.code]) {
      code = exception.code;
      message = exception.message || ErrorMessage[code];
    } else {
      this.logger.error(`Unhandled exception: ${exception?.message || exception}`, exception?.stack);
    }

    const apiResponse = ApiResponse.error(code, message);
    apiResponse.trace_id = traceId;

    response.status(httpStatus === 200 ? HttpStatus.OK : httpStatus).json(apiResponse);
  }
}
