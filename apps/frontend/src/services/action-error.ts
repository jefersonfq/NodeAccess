/** Which explanation helps the person after a refused action. `null` keeps the message of the action itself. */
export function actionErrorKey(error: unknown): string | null {
  const response = (error as { response?: { status?: number } } | undefined)?.response
  if (!response) return (error as { isAxiosError?: boolean } | undefined)?.isAxiosError ? 'actionError.noAnswer' : null
  if (response.status === 403) return 'actionError.forbidden'
  if (response.status === 404) return 'actionError.gone'
  return [502, 503, 504].includes(response.status ?? 0) ? 'actionError.noAnswer' : null
}
