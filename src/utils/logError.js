function logError(logger, operation, stage, error) {
  // Log only diagnostic fields, never raw errors, credentials, or request bodies.
  const diagnostic = { stage };
  if (/^[A-Za-z]{1,80}$/.test(error?.name)) diagnostic.name = error.name;
  if (Number.isSafeInteger(error?.code) || /^[A-Z_]{1,40}$/.test(error?.code)) {
    diagnostic.code = error.code;
  }
  if (/^[A-Za-z]{1,40}$/.test(error?.syscall)) diagnostic.syscall = error.syscall;
  logger.error(`${operation} failed`, diagnostic);
}

module.exports = { logError };
