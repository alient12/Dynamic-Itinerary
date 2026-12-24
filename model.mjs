import trip from './public/trip.json' with {type:'json'};
import {createModel} from './model-core.mjs';
export {createModel,normalizeTrip,parseTime,THEMES,LEGACY_TRIP_ID} from './model-core.mjs';
export const {TRIP,DAYS,PLACES,BLOCKS,ITEMS,PACKING,ACTIVITY_TYPES,REMOVABLE,packingItems,packingLabel,itemFor,mayRemove,blockItems,customMoveCandidate,relocateCandidate,moveScope,fresh,upgradeState,schedule,validate,futureAt,insertionCandidates,insertionDraft,timelineSegments,timelineResize,timelineAllocate,timelineCreate}=createModel(trip);
