/* Presentation-only camera for the current native Robo scene.
 * Source: ScreenManager.setStageData; ScrollDefine; ScrollManagerBase
 * updateScrollPos/updateScrollRectSize; MapDataModel.setMapBeginPos/reset.
 * See evidence/robo_scene_audit/ROBO_SCENE_AUDIT.md in the M7 workspace.
 * No combat, movement, collision or server state is changed here.
 */

const MIN_VIEW_WIDTH = 1000;
const MIN_VIEW_HEIGHT = 600;
const FREE_WIDTH = 200;
const FREE_HEIGHT = 50;

// AS3 int parameters/locals truncate toward zero and convert to signed int32.
const int32 = value => Number(value) | 0;

function followAxis(begin, position, viewSize, mapSize, freeSize) {
  // Keep the original relative distance for both comparisons, as AS3 does.
  // In particular, do not center the actor or clamp begin before this step.
  const distance = int32(position - begin);
  const upper = int32((viewSize + freeSize) / 2);
  const lower = int32((viewSize - freeSize) / 2);
  if (distance > upper) {
    begin = int32(begin + distance - upper);
    if (begin > mapSize - viewSize) begin = int32(mapSize - viewSize);
  }
  if (distance < lower) {
    begin = int32(begin - (lower - distance));
    if (begin < 0) begin = 0;
  }
  // MapDataModel.updateScrollParams floors the maximum origin at zero;
  // setMapBeginPos then clips the result to the map's full bitmap bounds.
  return Math.max(0, Math.min(begin, Math.max(0, mapSize - viewSize)));
}

export class RoboCamera {
  constructor({stageWidth = MIN_VIEW_WIDTH, stageHeight = MIN_VIEW_HEIGHT,
    mapWidth = 2400, mapHeight = 2400, centerSmallMap = false} = {}) {
    this.beginX = 0;
    this.beginY = 0;
    this.followedX = 0;
    this.followedY = 0;
    this.resize(stageWidth, stageHeight, mapWidth, mapHeight, {centerSmallMap});
  }

  // Call for a new scene, then follow the actual native self position. A
  // respawn within the same scene retains camera history in the Flash client.
  reset() {
    this.beginX = 0;
    this.beginY = 0;
    this.followedX = 0;
    this.followedY = 0;
    return this.snapshot();
  }

  resize(stageWidth, stageHeight, mapWidth = this.mapWidth, mapHeight = this.mapHeight,
    {centerSmallMap = false, mobileZoom = 1} = {}) {
    this.stageWidth = int32(stageWidth);
    this.stageHeight = int32(stageHeight);
    const z = Number.isFinite(mobileZoom) && mobileZoom > 0.3 && mobileZoom < 1 ? mobileZoom : 1;
    this.zoom = z;
    this.viewWidth = Math.max(MIN_VIEW_WIDTH, this.stageWidth) / z;
    this.viewHeight = Math.max(MIN_VIEW_HEIGHT, this.stageHeight) / z;
    this.mapWidth = int32(mapWidth);
    this.mapHeight = int32(mapHeight);
    this.stageOffsetX = 0;
    this.stageOffsetY = 0;
    if (centerSmallMap && this.mapWidth > 0 && this.stageWidth >= this.mapWidth) {
      this.viewWidth = this.mapWidth;
      this.stageOffsetX = (Number(stageWidth) - this.mapWidth) / 2;
    }
    if (centerSmallMap && this.mapHeight > 0 && this.stageHeight >= this.mapHeight) {
      this.viewHeight = this.mapHeight;
      this.stageOffsetY = (Number(stageHeight) - this.mapHeight) / 2;
    }
    return this.follow(this.followedX, this.followedY);
  }

  follow(worldX, worldY) {
    this.followedX = int32(worldX);
    this.followedY = int32(worldY);
    this.beginX = followAxis(this.beginX, this.followedX,
      this.viewWidth, this.mapWidth, FREE_WIDTH);
    this.beginY = followAxis(this.beginY, this.followedY,
      this.viewHeight, this.mapHeight, FREE_HEIGHT);
    return this.snapshot();
  }

  snapshot() {
    return {
      beginX: this.beginX,
      beginY: this.beginY,
      viewWidth: this.viewWidth,
      viewHeight: this.viewHeight,
      zoom: this.zoom,
      centerX: this.beginX + this.viewWidth / 2,
      centerY: this.beginY + this.viewHeight / 2,
      // Positive offsets are presentation-only margins around a small PvE
      // map. The camera center already includes this placement; all drawing
      // and screen/world input use the same transform, with no second shift.
      // Smaller windows retain the native minimum logical viewport/clipping.
      stageOffsetX: this.stageOffsetX,
      stageOffsetY: this.stageOffsetY,
      stageWidth: this.stageWidth,
      stageHeight: this.stageHeight,
      mapWidth: this.mapWidth,
      mapHeight: this.mapHeight,
      followedX: this.followedX,
      followedY: this.followedY,
    };
  }
}
