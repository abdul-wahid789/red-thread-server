export const AI_TOOL_DECLARATIONS = [
  {
    name: "search_matching_requests",
    description:
      "Search open pending blood donation requests that match a blood group, district, or upazila. Use when a user asks who needs blood or wants to find a request to donate to.",
    parameters: {
      type: "OBJECT",
      properties: {
        bloodGroup: {
          type: "STRING",
          description: "Optional blood group: A+, A-, B+, B-, AB+, AB-, O+, O-",
        },
        district: {
          type: "STRING",
          description: "Optional Bangladesh district name, e.g. Dhaka",
        },
        upazila: {
          type: "STRING",
          description: "Optional upazila name",
        },
      },
    },
  },
  {
    name: "search_donors",
    description:
      "Search active verified blood donors by blood group, district, or upazila.",
    parameters: {
      type: "OBJECT",
      properties: {
        bloodGroup: {
          type: "STRING",
          description: "Optional blood group: A+, A-, B+, B-, AB+, AB-, O+, O-",
        },
        district: {
          type: "STRING",
          description: "Optional district name",
        },
        upazila: {
          type: "STRING",
          description: "Optional upazila name",
        },
      },
    },
  },
  {
    name: "get_my_requests",
    description:
      "List the logged-in user's own created blood donation requests.",
    parameters: {
      type: "OBJECT",
      properties: {
        status: {
          type: "STRING",
          description: "Optional status filter: pending, inprogress, done, canceled",
        },
      },
    },
  },
  {
    name: "get_all_requests",
    description:
      "List all blood donation requests across the network. Allowed ONLY for Volunteer and Admin roles.",
    parameters: {
      type: "OBJECT",
      properties: {
        status: {
          type: "STRING",
          description: "Optional status filter: pending, inprogress, done, canceled",
        },
      },
    },
  },
  {
    name: "create_blood_request",
    description:
      "Propose creating a new blood donation request. Requires user confirmation before writing to database. Ask the user for any missing required fields before calling this tool.",
    parameters: {
      type: "OBJECT",
      properties: {
        recipientName: { type: "STRING" },
        recipientDistrict: { type: "STRING" },
        recipientUpazila: { type: "STRING" },
        hospitalName: { type: "STRING" },
        fullAddress: { type: "STRING" },
        bloodGroup: {
          type: "STRING",
          description: "A+, A-, B+, B-, AB+, AB-, O+, O-",
        },
        unitsNeeded: {
          type: "INTEGER",
          description: "Number of units needed (1-10, defaults to 1)",
        },
        donationDate: {
          type: "STRING",
          description: "YYYY-MM-DD",
        },
        donationTime: {
          type: "STRING",
          description: "HH:MM (24h format, e.g. 14:30)",
        },
        requestMessage: { type: "STRING" },
      },
      required: [
        "recipientName",
        "recipientDistrict",
        "recipientUpazila",
        "hospitalName",
        "fullAddress",
        "bloodGroup",
        "donationDate",
        "donationTime",
        "requestMessage",
      ],
    },
  },
  {
    name: "donate_to_request",
    description:
      "Propose pledging/donating blood for an open donation request as the currently logged-in user. Requires confirmation.",
    parameters: {
      type: "OBJECT",
      properties: {
        requestId: {
          type: "STRING",
          description: "24-char MongoDB ID of the blood donation request",
        },
        donorPhone: {
          type: "STRING",
          description: "Optional contact phone number for this request",
        },
      },
      required: ["requestId"],
    },
  },
  {
    name: "assign_donor_to_request",
    description:
      "Propose assigning a specific registered donor (by email) to a blood donation request and marking it inprogress. Allowed ONLY for Volunteer and Admin roles. Requires confirmation.",
    parameters: {
      type: "OBJECT",
      properties: {
        requestId: { type: "STRING" },
        donorEmail: { type: "STRING" },
        donorPhone: { type: "STRING" },
      },
      required: ["requestId", "donorEmail"],
    },
  },
  {
    name: "update_request_status",
    description:
      "Propose updating a donation request status (inprogress, done, or canceled). Volunteers/Admins can update any request; Donors can only update their own inprogress requests to done or canceled. Requires confirmation.",
    parameters: {
      type: "OBJECT",
      properties: {
        requestId: { type: "STRING" },
        status: {
          type: "STRING",
          description: "inprogress, done, or canceled",
        },
      },
      required: ["requestId", "status"],
    },
  },
  {
    name: "delete_blood_request",
    description:
      "Propose permanently deleting a blood donation request. Allowed ONLY for the request creator or Admin (Volunteers do NOT have permission). Requires confirmation.",
    parameters: {
      type: "OBJECT",
      properties: {
        requestId: { type: "STRING" },
      },
      required: ["requestId"],
    },
  },
] as const;

export const WRITE_TOOL_NAMES = new Set([
  "create_blood_request",
  "donate_to_request",
  "assign_donor_to_request",
  "update_request_status",
  "delete_blood_request",
]);
