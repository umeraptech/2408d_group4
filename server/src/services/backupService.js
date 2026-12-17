const fs = require('fs/promises');
const path = require('path');
const { execFile } = require('child_process');
const cron = require('node-cron');
const { logger } = require('../config/logger');

function backupDir() {
  return path.resolve(process.env.BACKUP_DIR || './backups');
}

async function pruneBackups(dir, keep = 7) {
  const targetDir = dir || backupDir();
  let entries;
  try {
    entries = await fs.readdir(targetDir);
  } catch (err) {
    return 0;
  }
  const backups = entries.filter((f) => f.endsWith('.gz')).sort();
  const excess = backups.slice(0, Math.max(backups.length - keep, 0));
  let removed = 0;
  for (const file of excess) {
    await fs.unlink(path.join(targetDir, file));
    removed += 1;
  }
  return removed;
}

async function notifyAdminsOnFailure(err) {
  try {
    const { notify } = require('./notificationService');
    await notify('admin', {
      type: 'system',
      title: 'Database backup failed',
      message: `Backup failed: ${err.message}`,
      link: '/dashboard/settings',
    });
  } catch (notifyErr) {
    logger.error(`Backup failure notification failed: ${notifyErr.message}`);
  }
}

async function runBackup() {
  const dir = backupDir();
  await fs.mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const archivePath = path.join(dir, `backup-${stamp}.gz`);
  const uri = process.env.MONGO_URI;

  if (!uri) {
    const err = new Error('MONGO_URI is not set');
    await notifyAdminsOnFailure(err);
    return { success: false, error: err.message, path: null };
  }

  return new Promise((resolve) => {
    execFile(
      'mongodump',
      [`--uri=${uri}`, '--gzip', `--archive=${archivePath}`],
      async (err) => {
        if (err) {
          logger.error(`Database backup failed: ${err.message}`);
          await notifyAdminsOnFailure(err);
          resolve({ success: false, error: err.message, path: null });
          return;
        }
        const removed = await pruneBackups(dir, 7);
        logger.info(`Database backup written to ${archivePath} (pruned ${removed} old backup(s))`);
        resolve({ success: true, error: null, path: archivePath });
      }
    );
  });
}

function startBackupCron() {
  cron.schedule('0 3 * * *', async () => {
    try {
      await runBackup();
    } catch (err) {
      logger.error(`Scheduled backup failed: ${err.message}`);
    }
  });
  logger.info('Database backup cron scheduled (daily 03:00)');
}

module.exports = { runBackup, pruneBackups, startBackupCron, backupDir };
