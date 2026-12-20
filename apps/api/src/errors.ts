export class HttpError extends Error {
  constructor(public statusCode: number, public code: string, message: string) { super(message) }
}
export const notFound = () => new HttpError(404, 'NOT_FOUND', '找不到指定資料')
