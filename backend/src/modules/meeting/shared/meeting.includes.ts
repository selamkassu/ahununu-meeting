/**
 * Common include object for single meeting retrieval
 */
export const detailInclude = {
  organizer: {
    select: { id: true, name: true, email: true, avatarColor: true },
  },
  approvedBy: {
    select: { id: true, name: true, email: true, avatarColor: true },
  },
  department: true,
  participants: {
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          avatarColor: true,
          role: true,
          jobTitle: true,
          department: { select: { id: true, name: true } },
        },
      },
    },
  },
  agendaItems: { orderBy: { order: "asc" as const } },
  minutes: {
    include: {
      recordedBy: { select: { id: true, name: true } },
      attendee: {
        select: {
          id: true,
          name: true,
          avatarColor: true,
          jobTitle: true,
          department: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: [{ type: "asc" as const }, { createdAt: "asc" as const }],
  },
  decisions: { orderBy: { decisionDate: "desc" as const } },
  actionItems: {
    include: {
      assignedTo: { select: { id: true, name: true, avatarColor: true, email: true } },
      assignees: {
        include: {
          user: { select: { id: true, name: true, avatarColor: true, email: true } },
        },
      },
      department: { select: { id: true, name: true } },
    },
    orderBy: { deadline: "asc" as const },
  },
  documents: { include: { uploadedBy: { select: { id: true, name: true } } } },
  participantSignatures: {
    select: {
      id: true,
      userId: true,
      meetingId: true,
      signerName: true,
      signerRole: true,
      signedAt: true,
      bypassReason: true,
      userAgent: true,
      signatureDataUrl: true,
      user: { select: { id: true, name: true, avatarColor: true, jobTitle: true, role: { select: { name: true } } } },
    },
    orderBy: { signedAt: "asc" as const },
  },
};

/**
 * Lightweight include for workflow state changes (approve, unlock, complete, signatures)
 * Avoids executing sequential subqueries over cloud database.
 */
export const workflowInclude = {
  organizer: { select: { id: true, name: true, email: true, avatarColor: true } },
  approvedBy: { select: { id: true, name: true, email: true, avatarColor: true } },
  department: true,
  participantSignatures: {
    select: {
      id: true,
      userId: true,
      meetingId: true,
      signerName: true,
      signerRole: true,
      signedAt: true,
      bypassReason: true,
      userAgent: true,
      signatureDataUrl: true,
      user: { select: { id: true, name: true, avatarColor: true, jobTitle: true, role: { select: { name: true } } } },
    },
    orderBy: { signedAt: "asc" as const },
  },
};

