/**
 * 计算顶部批量插入后需要更新的旧数据顺序
 *
 * 新数据的 position 已由 toDBDownloadInfo 写成 0 .. newItemCount-1，
 * 本函数只负责把插入点之后的旧数据挪到新位置，避免它们与新数据抢占同一 position。
 *
 * @param newItemCount 本次插入到顶部的数据条数
 * @param idsAfterInsert 插入完成后的完整 id 顺序
 * @returns 插入点之后各旧数据的 { id, position }，position 等于其在完整顺序中的下标
 */
export const buildTopInsertPositions = (newItemCount: number, idsAfterInsert: readonly string[]): Array<{ id: string, position: number }> => {
  return idsAfterInsert.slice(newItemCount).map((id, index) => ({ id, position: newItemCount + index }))
}
