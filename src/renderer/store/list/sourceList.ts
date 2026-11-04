/**
 * 在已收藏列表里按「来源 + 上游原始 id」查找目标列表。
 *
 * sourceListId 保存的是上游原始 id：歌单为裸 id，排行榜带 `board__` 前缀。
 * 不同平台可能存在同号歌单，且排行榜 id 与歌单 id 可能撞号，因此必须连同
 * source 一起比较；只比对 sourceListId 会互相误判。
 */
export const findCollectedList = (lists: S.List.UserListInfo[], source: S.OnlineSource, sourceListId: string): S.List.UserListInfo | undefined => {
  return lists.find(l => l.source === source && l.sourceListId === sourceListId)
}
