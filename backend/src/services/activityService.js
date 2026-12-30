import Activity from '../models/Activity.js';
import logger from '../utils/logger.js';

const descriptions = {
  'auth.signup': 'Created an account',
  'auth.login': 'Signed in',
  'auth.logout': 'Signed out',
  'note.created': 'Created a note',
  'note.updated': 'Updated a note',
  'note.deleted': 'Deleted a note',
  'note.pinned': 'Pinned a note',
  'note.unpinned': 'Unpinned a note',
  'note.tagged': 'Updated note tags',
};

export async function recordActivity({ userId, type, resourceId = null, log = logger }) {
  try {
    const activity = await Activity.create({
      userId,
      type,
      description: descriptions[type],
      resourceId,
    });

    log.info({ event: type, userId: userId.toString() }, descriptions[type]);
    return activity;
  } catch (error) {
    log.error({
      event: 'activity.record_failed',
      activityType: type,
      userId: userId.toString(),
      errorName: error.name,
      errorCode: error.code,
    }, 'Could not persist activity record');
    return null;
  }
}
