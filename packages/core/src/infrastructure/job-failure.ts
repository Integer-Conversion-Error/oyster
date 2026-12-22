// A failed email job can contain login codes, addresses and one-use
// confirmation links in either its data or the underlying provider error.
export function jobFailure(
  error: unknown,
  job?: { name: string; id?: string; queueName?: string; data?: unknown }
): [unknown, Record<string, unknown>] {
  if (job?.name === 'notification.email.send') {
    return [
      new Error('Email delivery failed.'),
      { jobName: job.name, queueName: 'notification' },
    ];
  }

  return [
    error,
    {
      jobData: job?.data,
      jobId: job?.id,
      jobName: job?.name,
      queueName: job?.queueName,
    },
  ];
}
