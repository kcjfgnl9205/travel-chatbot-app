import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Response } from 'express';

import { V2DbUnavailableError, mysqlCodeOf } from '../db/v2-db.service';

/**
 * v2 관리 API 의 DB 오류 → HTTP.
 *
 * 관리 화면은 "왜 저장이 안 됐나" 를 사람에게 보여줘야 한다. 중복·외래키·검사 제약을
 * 500 으로 뭉개면 화면은 "서버 오류" 밖에 못 보여주고, 사람은 같은 값을 다시 넣는다.
 */
const MAPPED: Record<string, { status: number; message: string }> = {
  ER_DUP_ENTRY: { status: 409, message: '이미 있는 값이다 (고유 키가 겹친다)' },
  ER_ROW_IS_REFERENCED: { status: 409, message: '다른 데이터가 이 행을 가리키고 있어 지울 수 없다' },
  ER_ROW_IS_REFERENCED_2: { status: 409, message: '다른 데이터가 이 행을 가리키고 있어 지울 수 없다' },
  ER_NO_REFERENCED_ROW: { status: 400, message: '가리키는 행이 없다 (id·코드를 확인한다)' },
  ER_NO_REFERENCED_ROW_2: { status: 400, message: '가리키는 행이 없다 (id·코드를 확인한다)' },
  ER_CHECK_CONSTRAINT_VIOLATED: { status: 400, message: '값이 허용 범위를 벗어났다' },
  ER_DATA_TOO_LONG: { status: 400, message: '값이 너무 길다' },
  ER_WARN_DATA_OUT_OF_RANGE: { status: 400, message: '값이 허용 범위를 벗어났다' },
  ER_TRUNCATED_WRONG_VALUE: { status: 400, message: '값의 형식이 틀렸다' },
  ER_TRUNCATED_WRONG_VALUE_FOR_FIELD: { status: 400, message: '값의 형식이 틀렸다' },
};

@Catch()
export class V2AdminExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('V2Admin');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      res
        .status(exception.getStatus())
        .json(typeof body === 'string' ? { statusCode: exception.getStatus(), message: body } : body);
      return;
    }
    if (exception instanceof V2DbUnavailableError) {
      res.status(503).json({ statusCode: 503, message: exception.message, error: 'Service Unavailable' });
      return;
    }

    const code = mysqlCodeOf(exception);
    const mapped = code ? MAPPED[code] : undefined;
    if (mapped) {
      res.status(mapped.status).json({
        statusCode: mapped.status,
        message: mapped.message,
        // 어느 키·제약인지 보여야 고칠 수 있다. 관리자만 보는 응답이다.
        detail: String((exception as { sqlMessage?: unknown }).sqlMessage ?? '').slice(0, 300),
        code,
      });
      return;
    }

    this.logger.error(`unhandled ${code ?? ''} ${(exception as Error)?.stack ?? exception}`);
    res.status(500).json({ statusCode: 500, message: '서버 오류' });
  }
}
