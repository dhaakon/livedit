// A change request's life, as the owner sees it.
export const ACTIVE = ['summarizing', 'queued', 'implementing', 'building', 'publishing'];
export const NEEDS_YOU = ['awaiting_review', 'ready_for_preview', 'needs_answers', 'failed'];

export const STATUS_TEXT = {
  summarizing: 'Reading your notes…',
  awaiting_review: 'Check this list',
  queued: 'Waiting its turn…',
  implementing: 'Making the changes…',
  building: 'Checking everything still works…',
  needs_answers: 'A question for you',
  ready_for_preview: 'Ready to look at',
  publishing: 'Making it live…',
  published: 'Published',
  failed: 'Needs a hand',
};

// Badge tone: orange where it is the owner's move, quiet while Claude works.
export const STATUS_TONE = {
  awaiting_review: 'accent',
  needs_answers: 'accent',
  ready_for_preview: 'accent',
  published: 'success',
  failed: 'danger',
};

// The five stops every change passes through, and where each status sits.
export const STEPS = [{ title: 'Notes' }, { title: 'Check' }, { title: 'Build' }, { title: 'Preview' }, { title: 'Live' }];
export const STEP_OF = {
  summarizing: 0,
  awaiting_review: 1,
  queued: 2,
  implementing: 2,
  building: 2,
  needs_answers: 2,
  failed: 2,
  ready_for_preview: 3,
  publishing: 4,
  published: 5,
};
