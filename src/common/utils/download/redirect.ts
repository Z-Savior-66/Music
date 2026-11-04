/**
 * 判断响应状态码是否属于需要跟随的重定向
 *
 * 301/302/303/307/308 都可能出现在下载链路上，只认 302 会让其余情况被当作下载失败处理。
 *
 * @param statusCode 响应状态码，未知时可能是 undefined
 */
export const isRedirectStatus = (statusCode: number | undefined): boolean => {
  return statusCode === 301 || statusCode === 302 || statusCode === 303 || statusCode === 307 || statusCode === 308
}

/**
 * 把重定向响应的 Location 解析为可直接请求的绝对地址
 *
 * 部分 CDN 在 Location 里返回相对地址（如 `/cdn/a.mp3`），直接交给 `new URL()` 会抛 ERR_INVALID_URL，
 * 因此必须以发起本次请求的 url 作为基准解析：相对地址按原请求的协议与主机补全，绝对地址原样保留。
 * 非法输入交由调用方捕获处理，此处不吞掉 TypeError。
 *
 * @param location 响应头 Location 的原始值
 * @param baseUrl 发起本次请求的完整 url
 */
export const resolveRedirectUrl = (location: string, baseUrl: string): string => {
  return new URL(location, baseUrl).toString()
}
