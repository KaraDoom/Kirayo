/**
 * Every fee, percentage, deadline, gap and limit in Kirayo lives here.
 * Money is in whole rupees.
 */
export const settings = {
  timeZone: "Asia/Kolkata",

  hostPlan: {
    monthlyFeeInr: 999,
    startsAfterCompletedBookings: 2,
  },

  booking: {
    minimumNoticeHours: 12,
    maxDaysAhead: 90,
    maxHours: 12,
    startEveryMinutes: 30,
    maxOpenRequestsPerGuest: 10,
    hostReplyHours: 2,
    replyClosesHoursBeforeStart: 3,
    advancePercent: 30,
    payAdvanceHours: 2,
    flagUnconfirmedAdvanceHours: 12,
    gapMinutes: { podcast: 30, kitchen: 60 },
  },

  cancellation: {
    fullRefundHoursBefore: 48,
    partRefundHoursBefore: 24,
    partRefundPercent: 50,
    noShowMinutes: 30,
    refundWithinHours: 24,
    hostCancellationsBeforePause: 2,
  },

  damage: {
    reportWithinHours: 24,
    maxKitchenDepositInr: 2000,
  },

  reports: {
    maxPhotos: 6,
    maxOpenPerPerson: 10,
  },

  listing: {
    minPhotos: 3,
    maxPhotos: 10,
    maxCharges: 8,
    maxPhotoUploadBytes: 10 * 1024 * 1024,
    resultsPerPage: 24,
  },

  signIn: {
    codeMinutes: 5,
    codeAttempts: 5,
    resendSeconds: 30,
    codesPerPhonePerHour: 5,
    codesPerAddressPerHour: 20,
    sessionDays: 30,
  },
} as const;
