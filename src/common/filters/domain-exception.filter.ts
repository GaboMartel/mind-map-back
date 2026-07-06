import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { DomainError } from '../errors/domain-error';
import { Request, Response } from 'express';

@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const error = this.toErrorResponse(exception);

    if (error.statusCode >= Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
      // Keep the API response stable, but expose the real stack in the backend terminal.
      console.error('[API_ERROR]', {
        correlationId: request.correlationId,
        exception,
      });
    }

    response.status(error.statusCode).json({
      code: error.code,
      message: error.message,
      correlationId: request.correlationId,
      details: error.details,
    });
  }

  private toErrorResponse(exception: unknown) {
    if (exception instanceof DomainError) {
      return {
        code: exception.code,
        message: exception.message,
        statusCode: exception.statusCode,
        details: exception.details,
      };
    }

    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      const message =
        typeof response === 'object' && response && 'message' in response
          ? String(response.message)
          : exception.message;

      return {
        code: message.includes('_') ? message : 'VALIDATION_ERROR',
        message,
        statusCode: exception.getStatus(),
        details: {},
      };
    }

    return {
      code: 'INTERNAL_ERROR',
      message: 'Ocurrio un error interno.',
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      details: {},
    };
  }
}
