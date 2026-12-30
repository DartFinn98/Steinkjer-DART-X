type BoardStatus = { finished: boolean }

export function getLiveStatus(
  boards: BoardStatus[],
  onlineBoards: BoardStatus[],
  loaded: boolean,
  loadError: boolean,
  onlineLoadError: boolean,
) {
  const activeCount = (loadError ? 0 : boards.filter((board) => !board.finished).length)
    + (onlineLoadError ? 0 : onlineBoards.filter((board) => !board.finished).length)
  return { activeCount, unavailable: loaded && (loadError || onlineLoadError) }
}
