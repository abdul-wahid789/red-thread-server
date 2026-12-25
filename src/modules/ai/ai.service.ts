import { ObjectId } from "mongodb";
import { getDb } from "../../config/db.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { AuthenticatedUser } from "../../shared/middleware/auth.ts";
import {
  createDonationRequest,
  deleteDonationRequest,
  donateToRequest,
  getAllDonationRequests,
  getDonationRequestById,
  getDonorCooldownStatus,
  getMyDonationRequests,
  getPublicPendingRequests,
  updateDonationRequestStatus,
} from "../donation-requests/donation-requests.service.ts";
import {
  BLOOD_GROUPS,
  type BloodGroup,
  type DonationRequestDocument,
  type DonationStatus,
} from "../donation-requests/donation-requests.types.ts";
import { validateCreateDonationRequest } from "../donation-requests/donation-requests.validation.ts";
import { searchPublicDonors } from "../donors/donors.service.ts";
import { AI_TOOL_DECLARATIONS, WRITE_TOOL_NAMES } from "./ai.tools.ts";
import type {
  AiChatMessage,
  AiChatResult,
  AiExecuteResult,
  AiPendingAction,
  AiWriteToolName,
} from "./ai.types.ts";

const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

interface GeminiPart {
  text?: string;
  functionCall?: {
    name: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    name: string;
    response: Record<string, unknown>;
  };
}

interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
  }>;
  error?: {
    message?: string;
  };
}

function getGeminiApiKey(): string {
  const key =
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    "";
  if (!key) {
    throw new AppError(
      500,
      "AI Chatbot is not configured on the server (missing GEMINI_API_KEY)."
    );
  }
  return key;
}

function buildSystemInstruction(user: AuthenticatedUser): string {
  const todayBst = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
  }).format(new Date());

  return [
    "You are RedThread AI Assistant, the intelligent clinical blood-donation & platform assistant for RedThread (Bangladesh).",
    `Current date (BST): ${todayBst}.`,
    `Authenticated user: name="${user.name}", email="${user.email}", role="${user.role}", status="${user.status}".`,
    "",
    "CORE CAPABILITIES:",
    "1. Answer blood donation questions clearly: donor eligibility (18-60 yrs, >=50 kg, 90-day whole-blood recovery window, normal hemoglobin & no recent infection/surgery), preparation (sleep 6-8h, iron-rich meal, 500ml water, photo ID), donation process, aftercare (rest 15 mins, hydrate 24-48h, avoid heavy lifting 24h), and blood group compatibility.",
    "2. Medical disclaimer: For personal medical questions or health conditions, always remind the user to consult a qualified healthcare professional.",
    "3. Help users find matching pending blood requests (search_matching_requests), find eligible donors (search_donors), inspect their own requests (get_my_requests), or—if Volunteer/Admin—inspect all requests (get_all_requests).",
    "4. Help users perform database actions via write tools (create_blood_request, donate_to_request, assign_donor_to_request, update_request_status, delete_blood_request). Write tools NEVER execute automatically—they present a confirmation card to the user first.",
    "",
    "STRICT ROLE & PERMISSION RULES:",
    "- donor / user: Can search requests/donors, view own requests, create requests, pledge to donate, mark their OWN inprogress requests as done/canceled, and delete their OWN requests. CANNOT view all network requests, CANNOT assign other donors, CANNOT mark someone else's request inprogress/done/canceled.",
    "- volunteer: Can do donor actions + view all requests + assign donors + update request status (inprogress/done/canceled). CANNOT delete or edit other users' requests.",
    "- admin: Full access to all actions.",
    "- If the user asks for an action outside their role permissions, politely refuse and state they do not have permission.",
    "- Never invent fake request IDs or donor emails; always call read tools first to look up real MongoDB records.",
    "- Format responses in clean Markdown (headings, bullet lists, bold key terms). Do NOT use LaTeX math ($...$); use plain symbols like >= 12.5 g/dL instead.",
    "- Keep responses concise, structured, and helpful.",
  ].join("\n");
}

async function runReadTool(
  name: string,
  args: Record<string, unknown>,
  user: AuthenticatedUser
): Promise<Record<string, unknown>> {
  if (name === "search_matching_requests") {
    const rawGroup =
      typeof args.bloodGroup === "string" ? args.bloodGroup.trim() : undefined;
    const bloodGroup =
      rawGroup && BLOOD_GROUPS.includes(rawGroup as BloodGroup)
        ? (rawGroup as BloodGroup)
        : undefined;
    const district =
      typeof args.district === "string"
        ? args.district.trim().toLowerCase()
        : undefined;
    const data = await getPublicPendingRequests({
      bloodGroup,
      limit: 25,
      page: 1,
    });
    const upazila =
      typeof args.upazila === "string"
        ? args.upazila.trim().toLowerCase()
        : undefined;
    const filtered = data.items
      .filter((r) =>
        district ? r.recipientDistrict.toLowerCase().includes(district) : true
      )
      .filter((r) =>
        upazila ? r.recipientUpazila.toLowerCase().includes(upazila) : true
      )
      .slice(0, 10);

    return {
      total: filtered.length,
      requests: filtered.map((r) => ({
        id: String(r._id),
        recipientName: r.recipientName,
        bloodGroup: r.bloodGroup,
        hospitalName: r.hospitalName,
        district: r.recipientDistrict,
        upazila: r.recipientUpazila,
        donationDate: r.donationDate,
        donationTime: r.donationTime,
        status: r.status,
      })),
    };
  }

  if (name === "search_donors") {
    const bloodGroup =
      typeof args.bloodGroup === "string" ? args.bloodGroup.trim() : undefined;
    const district =
      typeof args.district === "string" ? args.district.trim() : undefined;
    const upazila =
      typeof args.upazila === "string" ? args.upazila.trim() : undefined;

    const donors = await searchPublicDonors({
      bloodGroup,
      district,
      upazila,
      all: !bloodGroup && !district && !upazila,
    });

    return {
      total: donors.length,
      donors: donors.slice(0, 10).map((d) => ({
        name: d.name,
        bloodGroup: d.bloodGroup,
        district: d.district,
        upazila: d.upazila,
        phone: d.phone,
      })),
    };
  }

  if (name === "get_my_requests") {
    const status =
      typeof args.status === "string"
        ? (args.status.trim() as DonationStatus)
        : undefined;
    const data = await getMyDonationRequests(user, {
      status,
      page: 1,
      limit: 10,
    });
    return {
      total: data.total,
      requests: data.items.map((r) => ({
        id: String(r._id),
        recipientName: r.recipientName,
        bloodGroup: r.bloodGroup,
        hospitalName: r.hospitalName,
        donationDate: r.donationDate,
        donationTime: r.donationTime,
        status: r.status,
        donorName: r.donorName ?? null,
      })),
    };
  }

  if (name === "get_all_requests") {
    if (user.role !== "admin" && user.role !== "volunteer") {
      return {
        error:
          "Permission denied: Only Volunteers and Admins can view all network requests.",
      };
    }
    const status =
      typeof args.status === "string"
        ? (args.status.trim() as DonationStatus)
        : undefined;
    const data = await getAllDonationRequests({
      status,
      page: 1,
      limit: 10,
    });
    return {
      total: data.total,
      requests: data.items.map((r) => ({
        id: String(r._id),
        recipientName: r.recipientName,
        requesterName: r.requesterName,
        bloodGroup: r.bloodGroup,
        hospitalName: r.hospitalName,
        district: r.recipientDistrict,
        donationDate: r.donationDate,
        donationTime: r.donationTime,
        status: r.status,
        donorName: r.donorName ?? null,
      })),
    };
  }

  return { error: `Unknown tool: ${name}` };
}

async function prepareWriteAction(
  tool: AiWriteToolName,
  args: Record<string, unknown>,
  user: AuthenticatedUser
): Promise<{ pendingAction?: AiPendingAction; denialError?: string }> {
  if (tool === "create_blood_request") {
    const validated = validateCreateDonationRequest({
      ...args,
      unitsNeeded: args.unitsNeeded ?? 1,
    });
    return {
      pendingAction: {
        tool,
        title: "Confirm New Blood Request",
        summary: `Create a ${validated.bloodGroup} blood request for ${validated.recipientName} at ${validated.hospitalName}.`,
        details: [
          { label: "Recipient", value: validated.recipientName },
          {
            label: "Blood Group",
            value: `${validated.bloodGroup} (${validated.unitsNeeded} unit${validated.unitsNeeded > 1 ? "s" : ""})`,
          },
          { label: "Hospital", value: validated.hospitalName },
          {
            label: "Location",
            value: `${validated.recipientDistrict}, ${validated.recipientUpazila}`,
          },
          {
            label: "Schedule",
            value: `${validated.donationDate} · ${validated.donationTime}`,
          },
        ],
        payload: validated as unknown as Record<string, unknown>,
      },
    };
  }

  if (tool === "donate_to_request") {
    const requestId = String(args.requestId ?? "").trim();
    const doc = await getDonationRequestById(requestId);
    if (doc.requesterId === user.id) {
      return {
        denialError: "You cannot pledge to donate on your own request.",
      };
    }
    if (doc.status === "done" || doc.status === "canceled") {
      return {
        denialError: "This donation request is already closed.",
      };
    }
    const cooldown = await getDonorCooldownStatus({
      id: user.id,
      email: user.email,
    });
    if (cooldown.inCooldown && cooldown.eligibleAt) {
      const eligibleLabel = new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(cooldown.eligibleAt);
      return {
        denialError: `You are currently in your 90-day safe recovery cooldown (${cooldown.remainingDays} days remaining). You will be eligible again on ${eligibleLabel}.`,
      };
    }
    const donorPhone =
      typeof args.donorPhone === "string" ? args.donorPhone.trim() : "";

    return {
      pendingAction: {
        tool,
        title: "Confirm Blood Donation Pledge",
        summary: `Pledge to donate ${doc.bloodGroup} blood for ${doc.recipientName} at ${doc.hospitalName}.`,
        details: [
          { label: "Recipient", value: doc.recipientName },
          { label: "Blood Group", value: doc.bloodGroup },
          { label: "Hospital", value: doc.hospitalName },
          {
            label: "Schedule",
            value: `${doc.donationDate} · ${doc.donationTime}`,
          },
          ...(donorPhone ? [{ label: "Contact Phone", value: donorPhone }] : []),
        ],
        payload: {
          requestId,
          ...(donorPhone ? { donorPhone } : {}),
        },
      },
    };
  }

  if (tool === "assign_donor_to_request") {
    if (user.role !== "admin" && user.role !== "volunteer") {
      return {
        denialError:
          "Permission denied: Only Volunteers and Admins can assign a donor to a request.",
      };
    }
    const requestId = String(args.requestId ?? "").trim();
    const donorEmail = String(args.donorEmail ?? "").trim().toLowerCase();
    const donorPhone =
      typeof args.donorPhone === "string" ? args.donorPhone.trim() : "";
    const doc = await getDonationRequestById(requestId);

    const db = getDb();
    const donorDoc = await db
      .collection<{
        _id?: ObjectId;
        id?: string;
        name?: string;
        email?: string;
        phone?: string;
      }>("user")
      .findOne({ email: donorEmail });

    if (!donorDoc) {
      return {
        denialError: `No registered donor found with email "${donorEmail}".`,
      };
    }

    return {
      pendingAction: {
        tool,
        title: "Confirm Donor Assignment",
        summary: `Assign ${donorDoc.name ?? donorEmail} to ${doc.recipientName}'s ${doc.bloodGroup} request and mark it In Progress.`,
        details: [
          { label: "Recipient", value: doc.recipientName },
          { label: "Blood Group", value: doc.bloodGroup },
          { label: "Assigned Donor", value: donorDoc.name ?? donorEmail },
          { label: "Donor Email", value: donorEmail },
          {
            label: "Phone",
            value: donorPhone || donorDoc.phone || "On profile",
          },
        ],
        payload: {
          requestId,
          donorEmail,
          ...(donorPhone ? { donorPhone } : {}),
        },
      },
    };
  }

  if (tool === "update_request_status") {
    const requestId = String(args.requestId ?? "").trim();
    const nextStatus = String(args.status ?? "").trim() as
      | "inprogress"
      | "done"
      | "canceled";

    if (
      nextStatus !== "inprogress" &&
      nextStatus !== "done" &&
      nextStatus !== "canceled"
    ) {
      return {
        denialError: "Status must be 'inprogress', 'done', or 'canceled'.",
      };
    }

    const doc = await getDonationRequestById(requestId);
    const isOwner = doc.requesterId === user.id;
    const isStaff = user.role === "admin" || user.role === "volunteer";

    if (!isOwner && !isStaff) {
      return {
        denialError:
          "Permission denied: You do not have permission to update this request's status.",
      };
    }
    if (nextStatus === "inprogress" && !isStaff) {
      return {
        denialError:
          "Permission denied: Only Volunteers or Admins can mark a pending request In Progress.",
      };
    }

    return {
      pendingAction: {
        tool,
        title: "Confirm Status Update",
        summary: `Change ${doc.recipientName}'s request status from "${doc.status}" to "${nextStatus}".`,
        details: [
          { label: "Recipient", value: doc.recipientName },
          { label: "Current Status", value: doc.status },
          { label: "New Status", value: nextStatus },
        ],
        payload: { requestId, status: nextStatus },
      },
    };
  }

  if (tool === "delete_blood_request") {
    const requestId = String(args.requestId ?? "").trim();
    const doc = await getDonationRequestById(requestId);
    if (doc.requesterId !== user.id && user.role !== "admin") {
      return {
        denialError:
          "Permission denied: Only the request creator or an Admin can delete this request. Volunteers cannot delete requests.",
      };
    }

    return {
      pendingAction: {
        tool,
        title: "Confirm Request Deletion",
        summary: `Permanently delete ${doc.recipientName}'s ${doc.bloodGroup} blood request at ${doc.hospitalName}.`,
        details: [
          { label: "Recipient", value: doc.recipientName },
          { label: "Hospital", value: doc.hospitalName },
          { label: "Status", value: doc.status },
        ],
        payload: { requestId },
      },
    };
  }

  return { denialError: "Unsupported action." };
}

async function callGemini(
  contents: GeminiContent[],
  user: AuthenticatedUser
): Promise<GeminiPart[]> {
  const apiKey = getGeminiApiKey();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    GEMINI_MODEL
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: buildSystemInstruction(user) }],
      },
      contents,
      tools: [{ functionDeclarations: AI_TOOL_DECLARATIONS }],
      generationConfig: {
        temperature: 0.4,
      },
    }),
  });

  const data = (await response.json().catch(() => null)) as GeminiResponse | null;

  if (!response.ok) {
    throw new AppError(
      502,
      data?.error?.message ?? `Gemini API error (${response.status})`
    );
  }

  return data?.candidates?.[0]?.content?.parts ?? [];
}

export async function runAiChat(
  messages: AiChatMessage[],
  user: AuthenticatedUser
): Promise<AiChatResult> {
  if (messages.length === 0) {
    throw new AppError(400, "Please enter a message.");
  }

  const contents: GeminiContent[] = messages.slice(-12).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  for (let turn = 0; turn < 4; turn++) {
    const parts = await callGemini(contents, user);
    const functionCallPart = parts.find((p) => Boolean(p.functionCall));

    if (!functionCallPart?.functionCall) {
      const text = parts
        .map((p) => p.text ?? "")
        .join("\n")
        .trim();
      return {
        reply:
          text ||
          "I am here to help with RedThread blood requests, donor matching, and donation guidance.",
      };
    }

    const { name, args = {} } = functionCallPart.functionCall;

    if (WRITE_TOOL_NAMES.has(name)) {
      try {
        const prepared = await prepareWriteAction(
          name as AiWriteToolName,
          args,
          user
        );

        if (prepared.denialError) {
          contents.push({ role: "model", parts });
          contents.push({
            role: "user",
            parts: [
              {
                functionResponse: {
                  name,
                  response: { error: prepared.denialError },
                },
              },
            ],
          });
          continue;
        }

        if (prepared.pendingAction) {
          return {
            reply:
              "Please review and confirm this action below before I update the database.",
            pendingAction: prepared.pendingAction,
          };
        }
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : "Invalid action parameters.";
        contents.push({ role: "model", parts });
        contents.push({
          role: "user",
          parts: [
            {
              functionResponse: {
                name,
                response: { error: errMsg },
              },
            },
          ],
        });
        continue;
      }
    }

    // Read tool: execute immediately and feed results back to Gemini
    const toolResult = await runReadTool(name, args, user);
    contents.push({ role: "model", parts });
    contents.push({
      role: "user",
      parts: [
        {
          functionResponse: {
            name,
            response: toolResult,
          },
        },
      ],
    });
  }

  return {
    reply:
      "I checked the database, please let me know how you would like to proceed.",
  };
}

export async function executeAiWriteAction(
  tool: AiWriteToolName,
  payload: Record<string, unknown>,
  user: AuthenticatedUser
): Promise<AiExecuteResult> {
  if (tool === "create_blood_request") {
    const validated = validateCreateDonationRequest(payload);
    const created = await createDonationRequest(validated, user);
    return {
      message: `Blood request created for ${created.recipientName} (${created.bloodGroup}).`,
      requestId: String(created._id),
    };
  }

  if (tool === "donate_to_request") {
    const requestId = String(payload.requestId ?? "").trim();
    const donorPhone =
      typeof payload.donorPhone === "string"
        ? payload.donorPhone.trim()
        : undefined;
    const updated = await donateToRequest(requestId, user, donorPhone);
    return {
      message: `Donation pledge confirmed for ${updated.recipientName}. Current status: ${updated.status}.`,
      requestId: String(updated._id),
    };
  }

  if (tool === "assign_donor_to_request") {
    if (user.role !== "admin" && user.role !== "volunteer") {
      throw new AppError(
        403,
        "Only Volunteers and Admins can assign a donor to a request."
      );
    }

    const requestId = String(payload.requestId ?? "").trim();
    const donorEmail = String(payload.donorEmail ?? "").trim().toLowerCase();
    const donorPhoneInput =
      typeof payload.donorPhone === "string" ? payload.donorPhone.trim() : "";

    if (!ObjectId.isValid(requestId)) {
      throw new AppError(400, "Invalid donation request ID.");
    }

    const db = getDb();
    const donorDoc = await db
      .collection<{
        _id?: ObjectId;
        id?: string;
        name?: string;
        email?: string;
        phone?: string;
      }>("user")
      .findOne({ email: donorEmail });

    if (!donorDoc) {
      throw new AppError(404, "Assigned donor account not found.");
    }

    const donorId = donorDoc.id ?? String(donorDoc._id ?? "");
    const donorName = donorDoc.name ?? donorEmail;
    const resolvedPhone = donorPhoneInput || donorDoc.phone?.trim() || "";

    const requestsCol = db.collection<DonationRequestDocument>(
      "donation_requests"
    );
    const existing = await requestsCol.findOne({
      _id: new ObjectId(requestId),
    });
    if (!existing) {
      throw new AppError(404, "Donation request not found.");
    }
    if (existing.status === "done" || existing.status === "canceled") {
      throw new AppError(409, "This donation request is already closed.");
    }

    const nextConfirmedUnits = (existing.confirmedUnits ?? 0) + 1;
    const updated = await requestsCol.findOneAndUpdate(
      { _id: new ObjectId(requestId) },
      {
        $set: {
          status: "inprogress",
          donorId,
          donorName,
          donorEmail,
          ...(resolvedPhone ? { donorPhone: resolvedPhone } : {}),
          confirmedUnits: nextConfirmedUnits,
          updatedAt: new Date(),
        },
        $push: {
          confirmedDonors: {
            donorId,
            donorName,
            donorEmail,
            ...(resolvedPhone ? { donorPhone: resolvedPhone } : {}),
            confirmedAt: new Date(),
          },
        },
      },
      { returnDocument: "after" }
    );

    if (!updated) {
      throw new AppError(404, "Donation request not found.");
    }

    return {
      message: `Assigned ${donorName} to ${updated.recipientName}'s request and marked it In Progress.`,
      requestId: String(updated._id),
    };
  }

  if (tool === "update_request_status") {
    const requestId = String(payload.requestId ?? "").trim();
    const status = String(payload.status ?? "").trim() as
      | "inprogress"
      | "done"
      | "canceled";
    const updated = await updateDonationRequestStatus(requestId, status, user);
    return {
      message: `Updated ${updated.recipientName}'s request status to ${updated.status}.`,
      requestId: String(updated._id),
    };
  }

  if (tool === "delete_blood_request") {
    const requestId = String(payload.requestId ?? "").trim();
    await deleteDonationRequest(requestId, user);
    return {
      message: "Donation request permanently deleted.",
      requestId,
    };
  }

  throw new AppError(400, "Unsupported AI action.");
}
