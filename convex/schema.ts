import { customerAdjustmentFields } from "./customerAdjustmentFields";
import { ceramicBillingRules } from "./ceramicBillingFields";
import { regionValidator } from "./regionFields";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { rateSheetFields, tariffHistoryFields, agreementType } from "./rateSheetFields";
import { driverPhoneNumber } from "./driverPhoneFields";
import { ceramicRegion, ceramicShipmentSnapshot, ceramicStopOrder, ceramicBilling, ceramicAssignmentFields, ceramicRestoreMode } from "./ceramicTilesFields";

import { laneField, pricingUnit, loadTariff } from "./rateSheetFields";
import { assistantDateRange, captureDraft, captureRegion, voiceReview } from "./assistantFields";

export default defineSchema({
  assistantOperators: defineTable({
    userId: v.id("users"), enabled: v.boolean(), monthlyTurnLimit: v.optional(v.number()),
    updatedBy: v.id("users"), updatedAt: v.number(),
    lastVoiceStartedAt: v.optional(v.number()),
  }).index("by_user", ["userId"]),
  assistantUsage: defineTable({
    userId: v.id("users"), period: v.string(), turns: v.number(), captures: v.number(), reports: v.number(),
  }).index("by_user_period", ["userId", "period"]),
  assistantSessions: defineTable({
    userId: v.id("users"), region: captureRegion, date: v.string(), revision: v.number(),
    drafts: v.array(captureDraft), activeDraft: v.optional(v.string()),
    lastRoute: v.optional(v.id("dailyRoutes")), lastFingerprint: v.optional(v.string()),
    voiceReview: v.optional(voiceReview),
  }).index("by_user_region", ["userId", "region"]),
  assistantTurns: defineTable({
    sessionId: v.id("assistantSessions"), requestId: v.string(), message: v.string(), reply: v.string(),
    routeId: v.optional(v.id("dailyRoutes")),
    operation: v.optional(v.union(v.literal("capture"), v.literal("quantity"), v.literal("undo"))),
    previousQuantity: v.optional(v.string()), fingerprint: v.optional(v.string()), undone: v.optional(v.boolean()),
    reportRange: v.optional(assistantDateRange),
  }).index("by_session", ["sessionId"]).index("by_request", ["sessionId", "requestId"])
    .index("by_session_operation_undone", ["sessionId", "operation", "undone"]),
  assistantReports: defineTable({
    userId: v.id("users"), region: captureRegion, startDate: v.string(), endDate: v.string(),
    recipientIds: v.array(v.id("recipients")), recipients: v.array(v.string()),
    subject: v.string(), sender: v.string(), html: v.string(), signature: v.string(),
    rows: v.array(v.object({ routeId: v.id("dailyRoutes"), sequence: v.number(), version: v.string() })),
    status: v.union(v.literal("draft"), v.literal("queued"), v.literal("sending"), v.literal("sent"), v.literal("failed")),
    attempt: v.number(), approvedAt: v.optional(v.number()), startedAt: v.optional(v.number()),
    providerId: v.optional(v.string()), error: v.optional(v.string()),
  }).index("by_user_region", ["userId", "region"]).index("by_signature_user", ["signature", "userId"]),
  assistantReportApprovals: defineTable({
    signature: v.string(), reportId: v.id("assistantReports"),
  }).index("by_signature", ["signature"]),
  assistantReportedLoads: defineTable({
    routeId: v.id("dailyRoutes"), sequence: v.number(), version: v.string(),
  }).index("by_route_sequence", ["routeId", "sequence"])
    .index("by_route_sequence_version", ["routeId", "sequence", "version"]),
  tariffVersions: defineTable({
    customerId: v.id("customers"),
    effectiveDate: v.string(),
    sourceRevision: v.number(),
    sourceSheetId: v.optional(v.id("rateSheets")),
    agreementType: v.optional(agreementType), fuelCompositionPercent: v.optional(v.number()),
    defaultPricingUnit: pricingUnit,
    lanes: v.array(laneField),
    publishedBy: v.id("users"),
  }).index("by_customer_date", ["customerId", "effectiveDate"]),
  pricingAliases: defineTable({
    normalizedName: v.string(),
    customerId: v.id("customers"),
  }).index("by_name", ["normalizedName"]).index("by_customer", ["customerId"]),
  loadPricingEvents: defineTable({
    routeId: v.id("dailyRoutes"),
    pricingId: v.string(),
    actor: v.id("users"),
    rate: v.string(),
    rateType: v.string(),
    tariff: loadTariff,
    overridden: v.boolean(),
    reason: v.optional(v.string()),
  }).index("by_route", ["routeId"]),

  ceramicBillingSettings: defineTable({ ...ceramicBillingRules, effectiveDate: v.string(), customerId: v.optional(v.id("customers")), createdAt: v.number(), createdBy: v.id("users") }).index("by_effectiveDate", ["effectiveDate"]),
  ceramicBillingHistory: defineTable({ shipmentId: v.id("ceramicShipments"), routeDate: v.string(), version: v.number(), billing: ceramicBilling, recordedAt: v.number(), recordedBy: v.string(), reason: v.string() }).index("by_shipment", ["shipmentId"]),
  /** Append-only audit of explicit recoveries; source revisions and billing stay intact. */
  ceramicShipmentRestorations: defineTable({
    shipmentId: v.id("ceramicShipments"), region: ceramicRegion, version: v.number(),
    deletedAt: v.number(), deletedBy: v.optional(v.string()), restoredAt: v.number(), restoredBy: v.string(),
    routeIds: v.array(v.id("dailyRoutes")),
    mode: v.optional(ceramicRestoreMode), previousAssignedAt: v.optional(v.number()),
    previousAssignmentId: v.optional(v.id("ceramicAssignments")),
    previousAssignment: v.optional(v.object(ceramicAssignmentFields)),
  }).index("by_shipment", ["shipmentId"]),
  /** Current active version per Ceramic Tiles shipment; assignments survive revisions. */
  ceramicShipments: defineTable({
    region: ceramicRegion,
    shipmentNumber: v.string(),
    version: v.number(),
    fileHash: v.string(),
    snapshot: ceramicShipmentSnapshot,
    routeDate: v.optional(v.string()),
    plannerVersion: v.optional(v.number()),
    assignedAt: v.optional(v.number()),
    assignmentResetAt: v.optional(v.number()),
    driverId: v.optional(v.id("drivers")),
    truckId: v.optional(v.id("trucks")),
    driverInstructions: v.optional(v.object({
      stopOrder: v.optional(ceramicStopOrder),
      reviewedVersion: v.optional(v.number()),
      safetyNotes: v.string(),
      additionalNotes: v.string(),
      updatedAt: v.number(),
      updatedBy: v.string(),
    })),
    deletedAt: v.optional(v.number()), deletedBy: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    updatedBy: v.string(),
  })
    .index("by_region_number", ["region", "shipmentNumber"])
    .index("by_region_updated", ["region", "updatedAt"])
    .index("by_region_active_updated", ["region", "deletedAt", "updatedAt"]),
  /** Assignment snapshots drive both reports without adding local legs to Planner. */
  ceramicAssignments: defineTable(ceramicAssignmentFields).index("by_shipment", ["shipmentId"]).index("by_region_routeDate", ["region", "routeDate"])
    .index("by_region_active_routeDate", ["region", "deletedAt", "routeDate"]),
  /** Immutable prior and current revisions for review and traceability. */
  ceramicShipmentVersions: defineTable({
    shipmentId: v.id("ceramicShipments"),
    region: ceramicRegion,
    shipmentNumber: v.string(),
    version: v.number(),
    fileHash: v.string(),
    fileName: v.string(),
    storageId: v.optional(v.id("_storage")),
    snapshot: ceramicShipmentSnapshot,
    importedAt: v.number(),
    importedBy: v.string(),
  }).index("by_shipment", ["shipmentId"])
    .index("by_storage", ["storageId"]),

  /** Optional agreement fields keep existing records valid without a migration. */
  rateSheets: defineTable(rateSheetFields).index("by_customer", ["customerId"]),
  customerRateAdjustments: defineTable(customerAdjustmentFields).index("by_customer", ["customerId"]).index("by_sheet_effectiveDate", ["sheetId", "effectiveDate"]),
  /** Append-only tariff snapshots; retained when a live rate sheet is removed. */
  rateSheetHistory: defineTable(tariffHistoryFields)
    .index("by_customer", ["customerId"])
    .index("by_sheet", ["sheetId"]),
  /**
   * The diesel price history: what a litre cost on each date it changed, and the composition recorded against it. The movement in rand and the percentage are derived from the price before it on read, so neither is stored and neither can contradict the prices.
   */
  fuelPrices: defineTable({
    effectiveDate: v.string(),
    pricePerLitre: v.number(),
    /** Optional because a price can be recorded without one. Absent means not recorded, which is not the same as zero. */
    compositionPercent: v.optional(v.number()),
    notes: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    updatedBy: v.id("users"),
    updatedByEmail: v.string(),
  }).index("by_effectiveDate", ["effectiveDate"]),
  adminSettings: defineTable({
    mode: v.string(),
    passwordHash: v.string(),
  }),
  invoiceCounter: defineTable({
    lastNumber: v.float64(),
  }),
  appSettings: defineTable({
    expiryReminder30: v.boolean(),
    expiryReminder60: v.boolean(),
    expiryReminder90: v.boolean(),
    pushToken: v.optional(v.string()),
    stage1AlertDays: v.float64(),
    stage2AlertDays: v.float64(),
    stage3AlertDays: v.float64(),
  }),
  attachments: defineTable({
    fileName: v.string(),
    fileType: v.string(),
    fileUrl: v.string(),
    refId: v.optional(v.string()),
    refType: v.optional(v.string()),
    storageId: v.id("_storage"),
    taskId: v.optional(v.id("tasks")),
    uploadedAt: v.float64(),
    uploadedBy: v.string(),
  })
    .index("by_refId", ["refId"])
    .index("by_taskId", ["taskId"]),
  clientDisplaySettings: defineTable({
    clientId: v.string(),
    compactMode: v.boolean(),
    createdAt: v.float64(),
    reduceMotion: v.boolean(),
    theme: v.string(),
    updatedAt: v.float64(),
    zoomLevel: v.float64(),
  }).index("by_clientId", ["clientId"]),
  customers: defineTable({
    pricingDefaults: v.optional(v.object({ origin: v.optional(v.string()), fullLoadQuantity: v.optional(v.number()), fullLoadUnit: v.optional(pricingUnit) })),
    accountNumber: v.optional(v.string()),
    address: v.optional(v.string()),
    contactPerson: v.optional(v.string()),
    phone: v.optional(v.string()),
    createdAt: v.float64(),
    email: v.optional(v.string()),
    isActive: v.boolean(),
    name: v.string(),
    normalizedName: v.string(),
    note: v.optional(v.string()),
    vatNumber: v.optional(v.string()),
  })
    .index("by_accountNumber", ["accountNumber"])
    .index("by_normalizedName", ["normalizedName"]),
  dailyAvailability: defineTable({
    createdAt: v.float64(),
    createdBy: v.optional(v.string()),
    date: v.string(),
    dayKey: v.string(),
    drivers: v.array(v.string()),
    status: v.union(
      v.literal("available"),
      v.literal("unavailable"),
      v.literal("maintenance")
    ),
    trailers: v.array(v.string()),
    trucks: v.array(v.string()),
  })
    .index("by_date", ["date"])
    .index("by_day", ["dayKey"]),
  dailyRoutes: defineTable({
    ceramicShipmentId: v.optional(v.id("ceramicShipments")),
    ceramicVersion: v.optional(v.number()),
    ceramicBillingTotal: v.optional(v.number()), ceramicBillingTons: v.optional(v.number()),
    ceramicRatePerTon: v.optional(v.number()), ceramicExtraStopCharge: v.optional(v.number()),
    client: v.string(),
    createdAt: v.float64(),
    deletedAt: v.optional(v.float64()),
    driverName: v.optional(v.string()),
    fromLocation: v.optional(v.string()),
    fromLocations: v.optional(v.array(v.string())),
    isDeleted: v.optional(v.boolean()),
    kilometers: v.float64(),
    legs: v.optional(
      v.array(
        v.object({
          from: v.string(),
          kilometers: v.float64(),
          order: v.float64(),
          to: v.string(),
        })
      )
    ),
    loads: v.array(
      v.object({
        client: v.string(),
        fromLocations: v.array(v.string()),
        kilometers: v.optional(v.float64()),
        loadId: v.optional(v.string()),
        notes: v.optional(v.string()),
        quantity: v.string(),
        quantityType: v.string(),
        rate: v.string(),
        rateType: v.string(),
        pricingId: v.optional(v.string()),
        tariff: v.optional(loadTariff),
        subcontractorRate: v.optional(v.string()),
        subcontractorRateType: v.optional(v.string()),
        toLocations: v.array(v.string()),
      })
    ),
    notes: v.string(),
    offlineKey: v.optional(v.string()),
    rate: v.float64(),
    region: v.optional(
      regionValidator
    ),
    routeDate: v.string(),
    routeKilometers: v.optional(v.float64()),
    status: v.optional(v.string()),
    toLocations: v.array(v.string()),
    trailerFleetNo: v.optional(v.float64()),
    trailerFleetNoStr: v.optional(v.string()),
    subcontractorId: v.optional(v.id("subcontractors")),
    truckFleetNo: v.optional(v.float64()),
    truckFleetNoStr: v.optional(v.string()),
    routeOrder: v.optional(v.float64()),
    planningSource: v.optional(v.union(v.literal("board"))),
  })
    .index("by_ceramicShipmentId", ["ceramicShipmentId"])
    .index("by_offlineKey", ["offlineKey"])
    .index("by_region_routeDate_truckFleetNoStr", ["region", "routeDate", "truckFleetNoStr"])
    .index("by_routeDate", ["routeDate"])
    .index("by_routeDate_truckFleetNoStr", ["routeDate", "truckFleetNoStr"]),
  damageLogs: defineTable({
    assetType: v.string(),
    assetUnit: v.string(),
    closedAt: v.optional(v.string()),
    date: v.string(),
    notes: v.optional(v.string()),
    photoUrls: v.array(v.string()),
    status: v.string(),
  })
    .index("by_assetType", ["assetType"])
    .index("by_assetType_assetUnit", ["assetType", "assetUnit"])
    .index("by_assetUnit", ["assetUnit"]),
  drivers: defineTable({
    accessToken: v.optional(v.string()),
    createdAt: v.optional(v.float64()),
    driverId: v.optional(v.string()),
    driverName: v.optional(v.string()),
    failedPinAttempts: v.optional(v.float64()),
    fleetcorId: v.optional(v.string()),
    idNumber: v.optional(v.string()),
    isTest: v.optional(v.boolean()),
    licenseExpiryDate: v.optional(v.string()),
    name: v.optional(v.string()),
    pdpExpiryDate: v.optional(v.string()),
    phone: v.optional(v.string()),
    photoStorageId: v.optional(v.string()),
    additionalPhones: v.optional(v.array(driverPhoneNumber)),
    photoUrl: v.optional(v.string()),
    photoOriginalUrl: v.optional(v.string()),
    pinHash: v.optional(v.string()),
    pinSetAt: v.optional(v.float64()),
    status: v.optional(v.string()),
    subcontractorId: v.optional(v.id("subcontractors")),
    subStatus: v.optional(v.string()),
  }).index("by_driverId", ["driverId"]).index("by_driverName", ["driverName"]),
  fleetSetupBaseline: defineTable({
    assignments: v.array(
      v.object({
        trailerId: v.id("trailers"),
        truckId: v.id("trucks"),
      })
    ),
    locked: v.boolean(),
    setupDate: v.float64(),
  }),
  fleetSetupStatus: defineTable({ complete: v.boolean() }),
  invoices: defineTable({
    createdAt: v.float64(),
    invoiceNumber: v.string(),
    routeId: v.id("dailyRoutes"),
    snapshot: v.any(),
    totals: v.object({
      subtotal: v.float64(),
      totalAmount: v.float64(),
      vatAmount: v.float64(),
    }),
  })
    .index("by_invoiceNumber", ["invoiceNumber"])
    .index("by_routeId", ["routeId"]),
  subcontractors: defineTable({
    companyName: v.string(),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    status: v.optional(v.string()),
    createdAt: v.float64(),
  }),
  myDaySelections: defineTable({
    createdAt: v.float64(),
    itemId: v.string(),
    itemType: v.string(),
    label: v.string(),
    selectedDate: v.string(),
    completed: v.optional(v.boolean()),
  }).index("by_selectedDate", ["selectedDate"]),
  planningLoads: defineTable({
    loadDate: v.string(),
    region: regionValidator,
    client: v.string(),
    fromLocations: v.array(v.string()),
    toLocations: v.array(v.string()),
    quantity: v.optional(v.string()),
    quantityType: v.optional(v.string()),
    rate: v.optional(v.string()),
    rateType: v.optional(v.string()),
    kilometers: v.optional(v.float64()),
    notes: v.optional(v.string()),
    status: v.union(
      v.literal("unallocated"),
      v.literal("allocated"),
      v.literal("cancelled")
    ),
    allocatedRouteId: v.optional(v.id("dailyRoutes")),
    cancelledAt: v.optional(v.float64()),
    cancelledBy: v.optional(v.string()),
    createdAt: v.float64(),
    createdBy: v.optional(v.string()),
    batchKey: v.optional(v.string()),
  })
    .index("by_loadDate_region", ["loadDate", "region"])
    .index("by_loadDate_region_status", ["loadDate", "region", "status"])
    .index("by_batchKey", ["batchKey"])
    .index("by_allocatedRouteId", ["allocatedRouteId"]),
  pdpApplicationLogs: defineTable({
    action: v.string(),
    applicationId: v.id("pdpApplications"),
    driverId: v.id("drivers"),
    notes: v.optional(v.string()),
    performedBy: v.string(),
    timestamp: v.string(),
  })
    .index("by_applicationId", ["applicationId"])
    .index("by_driverId", ["driverId"]),
  pdpApplications: defineTable({
    card: v.optional(
      v.object({
        backAttachmentId: v.optional(v.id("attachments")),
        cardNumber: v.optional(v.string()),
        collectedAt: v.optional(v.float64()),
        frontAttachmentId: v.optional(v.id("attachments")),
      })
    ),
    contingencies: v.optional(
      v.array(
        v.object({
          note: v.optional(v.string()),
          performedBy: v.optional(v.string()),
          reasons: v.array(v.string()),
          timestamp: v.string(),
        })
      )
    ),
    contingency: v.optional(
      v.object({
        reason: v.string(),
        resolutionNote: v.string(),
      })
    ),
    createdAt: v.float64(),
    departedAt: v.optional(v.float64()),
    docAttachmentIds: v.optional(v.array(v.id("attachments"))),
    docsNotes: v.optional(v.string()),
    driverId: v.id("drivers"),
    expiry: v.optional(
      v.object({
        expiryDate: v.string(),
        reminderNotificationIds: v.optional(v.array(v.string())),
        setAt: v.float64(),
      })
    ),
    pdpType: v.optional(v.string()),
    retryCount: v.optional(v.float64()),
    returnAt: v.optional(v.float64()),
    status: v.string(),
    updatedAt: v.float64(),
  })
    .index("by_driverId", ["driverId"])
    .index("by_status", ["status"]),
  recipients: defineTable({
    email: v.string(),
    name: v.string(),
  }),
  taskResolutions: defineTable({
    expiryDate: v.optional(v.string()),
    refId: v.string(),
    refType: v.string(),
    resolvedAt: v.float64(),
    resolvedBy: v.string(),
  }).index("by_refId", ["refId"]),
  taskSnoozes: defineTable({
    refId: v.string(),
    snoozeUntil: v.float64(),
    snoozedBy: v.string(),
  }).index("by_refId", ["refId"]),
  tasks: defineTable({
    completed: v.boolean(),
    createdAt: v.float64(),
    description: v.optional(v.string()),
    dueDate: v.string(),
    priority: v.string(),
    relatedTo: v.optional(
      v.object({ id: v.string(), type: v.string() })
    ),
    title: v.string(),
  })
    .index("by_completed", ["completed"])
    .index("by_dueDate", ["dueDate"])
    .index("by_priority", ["priority"]),
  trailerRenewalLogs: defineTable({
    action: v.string(),
    notes: v.optional(v.string()),
    performedBy: v.string(),
    renewalId: v.id("trailerRenewals"),
    timestamp: v.string(),
    trailerId: v.id("trailers"),
  })
    .index("by_renewalId", ["renewalId"])
    .index("by_trailerId", ["trailerId"]),
  trailerRenewals: defineTable({
    expiry: v.optional(
      v.object({
        expiryDate: v.string(),
        setAt: v.float64(),
        setBy: v.string(),
      })
    ),
    initiatedAt: v.float64(),
    initiatedBy: v.string(),
    notes: v.optional(v.string()),
    status: v.union(
      v.literal("initiated"),
      v.literal("complete")
    ),
    trailerId: v.id("trailers"),
    updatedAt: v.float64(),
  })
    .index("by_status", ["status"])
    .index("by_trailerId", ["trailerId"]),
  trailerSwaps: defineTable({
    createdAt: v.string(),
    newTrailerId: v.optional(v.string()),
    notes: v.optional(v.string()),
    oldTrailerFleetNoStr: v.optional(v.string()),
    oldTrailerId: v.optional(v.string()),
    reason: v.string(),
    swapDate: v.string(),
    swapDateMs: v.optional(v.float64()),
    swapType: v.string(),
    trailerFleetNoStr: v.optional(v.string()),
    truckFleetNoStr: v.optional(v.string()),
    truckId: v.string(),
  }),
  trailers: defineTable({
    currentKm: v.optional(v.float64()),
    lastRenewalDate: v.optional(v.string()),
    licenseExpiryDate: v.optional(v.string()),
    receiptPhotoUrl: v.optional(v.string()),
    renewalNotes: v.optional(v.string()),
    serviceDueDate: v.optional(v.string()),
    serviceDueKm: v.optional(v.float64()),
    status: v.optional(v.string()),
    subStatus: v.optional(v.string()),
    trailerFleetNo: v.float64(),
    trailerFleetNoStr: v.string(),
    subcontractorId: v.optional(v.id("subcontractors")),
    trailers: v.array(
      v.object({
        length: v.string(),
        registration: v.string(),
      })
    ),
    type: v.string(),
  }).index("by_trailerFleetNoStr", ["trailerFleetNoStr"]),
  truckRenewalLogs: defineTable({
    action: v.string(),
    notes: v.optional(v.string()),
    performedBy: v.string(),
    renewalId: v.id("truckRenewals"),
    timestamp: v.string(),
    truckId: v.id("trucks"),
  })
    .index("by_renewalId", ["renewalId"])
    .index("by_truckId", ["truckId"]),
  truckRenewals: defineTable({
    expiry: v.optional(
      v.object({
        expiryDate: v.string(),
        setAt: v.float64(),
        setBy: v.string(),
      })
    ),
    initiatedAt: v.float64(),
    initiatedBy: v.string(),
    notes: v.optional(v.string()),
    status: v.union(
      v.literal("initiated"),
      v.literal("complete")
    ),
    truckId: v.id("trucks"),
    updatedAt: v.float64(),
  })
    .index("by_status", ["status"])
    .index("by_truckId", ["truckId"]),
  trucks: defineTable({
    createdAt: v.optional(v.float64()),
    currentKm: v.optional(v.float64()),
    currentTrailerId: v.optional(v.id("trailers")),
    fleetNumber: v.optional(v.string()),
    isTest: v.optional(v.boolean()),
    lastRenewalDate: v.optional(v.string()),
    licenseExpiryDate: v.optional(v.string()),
    make: v.optional(v.string()),
    model: v.optional(v.string()),
    receiptPhotoUrl: v.optional(v.string()),
    registration: v.optional(v.string()),
    renewalNotes: v.optional(v.string()),
    serviceDueDate: v.optional(v.string()),
    serviceDueKm: v.optional(v.float64()),
    status: v.optional(v.string()),
    subStatus: v.optional(v.string()),
    subcontractorId: v.optional(v.id("subcontractors")),
    tankCapacityLiters: v.optional(v.float64()),
    truckFleetNo: v.optional(v.string()),
  })
    .index("by_currentTrailerId", ["currentTrailerId"])
    .index("by_truckFleetNo", ["truckFleetNo"]),
  // Multi-user auth: one row per person who can sign in.
  // role: admin sees everything; regional sees only their assigned regions.
  users: defineTable({
    email: v.string(),
    passwordHash: v.string(),
    role: v.union(v.literal("admin"), v.literal("regional")),
    region: v.optional(regionValidator),
    regions: v.optional(v.array(regionValidator)),
    sessionToken: v.optional(v.string()),
    sessionExpiresAt: v.optional(v.float64()),
  })
    .index("by_email", ["email"])
    .index("by_role", ["role"])
    .index("by_sessionToken", ["sessionToken"]),
  // Multi-device sessions: one row per logged-in device/browser. Keeps the user
  // signed in on several devices at once — logging in on one device no longer
  // logs out another (the old single users.sessionToken was overwritten on
  // every login, which signed the previous device out).
  sessions: defineTable({
    userId: v.id("users"),
    token: v.string(),
    expiresAt: v.float64(),
    device: v.optional(v.string()),
    // Raw navigator.userAgent captured at login — used to show browser + OS on each device row
    userAgent: v.optional(v.string()),
    createdAt: v.float64(),
  })
    .index("by_token", ["token"])
    .index("by_userId", ["userId"]),
  // Web push (PWA) subscriptions — one per installed device/browser
  webPushSubscriptions: defineTable({
    endpoint: v.string(),
    keys: v.object({
      p256dh: v.string(),
      auth: v.string(),
    }),
    userAgent: v.optional(v.string()),
    lastSeenAt: v.float64(),
  })
    .index("by_endpoint", ["endpoint"]),
  // Driver birthday alerts — per user, per driver, per year. One row hides
  // this year's birthday for that user only (reappears next year).
  dismissedBirthdayAlerts: defineTable({
    userId: v.id("users"),
    driverId: v.id("drivers"),
    birthdayDate: v.string(), // this year's occurrence, e.g. "2026-08-04"
  })
    .index("by_userId_driverId", ["userId", "driverId"]),
});
