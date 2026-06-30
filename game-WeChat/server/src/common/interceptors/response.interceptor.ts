import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiResponse } from '../response/api-response';

@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<ApiResponse<T>> {
    const ctx = context.switchToHttp();
    const request = ctx.getRequest();
    const traceId = (request.headers['x-trace-id'] as string) || '';

    return next.handle().pipe(
      map((data) => {
        if (data instanceof ApiResponse) {
          data.trace_id = traceId;
          return data;
        }
        const resp = ApiResponse.success(data);
        resp.trace_id = traceId;
        return resp;
      }),
    );
  }
}
