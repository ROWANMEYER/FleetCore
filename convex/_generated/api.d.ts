/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as adminSettings from "../adminSettings.js";
import type * as agentDevelopment from "../agentDevelopment.js";
import type * as ai from "../ai.js";
import type * as assistantCapture from "../assistantCapture.js";
import type * as assistantCeramics from "../assistantCeramics.js";
import type * as assistantFields from "../assistantFields.js";
import type * as assistantGemini from "../assistantGemini.js";
import type * as assistantKnowledge from "../assistantKnowledge.js";
import type * as assistantOperators from "../assistantOperators.js";
import type * as assistantReports from "../assistantReports.js";
import type * as assistantVoice from "../assistantVoice.js";
import type * as attachments from "../attachments.js";
import type * as backfillRegion from "../backfillRegion.js";
import type * as backfillStatus from "../backfillStatus.js";
import type * as birthdays from "../birthdays.js";
import type * as captureCommands from "../captureCommands.js";
import type * as ceramicBilling from "../ceramicBilling.js";
import type * as ceramicBillingFields from "../ceramicBillingFields.js";
import type * as ceramicPlanning from "../ceramicPlanning.js";
import type * as ceramicRegionMigration from "../ceramicRegionMigration.js";
import type * as ceramicTiles from "../ceramicTiles.js";
import type * as ceramicTilesFields from "../ceramicTilesFields.js";
import type * as ceramicTilesMobile from "../ceramicTilesMobile.js";
import type * as cleanupTrailerSwaps from "../cleanupTrailerSwaps.js";
import type * as cleanup_trucks from "../cleanup_trucks.js";
import type * as crons from "../crons.js";
import type * as customerAdjustmentFields from "../customerAdjustmentFields.js";
import type * as customerImport from "../customerImport.js";
import type * as customerImportRules from "../customerImportRules.js";
import type * as customerValidation from "../customerValidation.js";
import type * as customers from "../customers.js";
import type * as dailyAvailability from "../dailyAvailability.js";
import type * as dailyOps from "../dailyOps.js";
import type * as dailyRoutes from "../dailyRoutes.js";
import type * as damageLogs from "../damageLogs.js";
import type * as dashboard from "../dashboard.js";
import type * as dataImport from "../dataImport.js";
import type * as displaySettings from "../displaySettings.js";
import type * as driverPhoneFields from "../driverPhoneFields.js";
import type * as driverPhonebook from "../driverPhonebook.js";
import type * as drivers from "../drivers.js";
import type * as emailTemplates from "../emailTemplates.js";
import type * as emails from "../emails.js";
import type * as fleet from "../fleet.js";
import type * as fleetImport from "../fleetImport.js";
import type * as fleetSetup from "../fleetSetup.js";
import type * as fleetStatus from "../fleetStatus.js";
import type * as fuelPriceFields from "../fuelPriceFields.js";
import type * as fuelPrices from "../fuelPrices.js";
import type * as health from "../health.js";
import type * as http from "../http.js";
import type * as invoices from "../invoices.js";
import type * as lib_driverContactAccess from "../lib/driverContactAccess.js";
import type * as migrations from "../migrations.js";
import type * as myDay from "../myDay.js";
import type * as notifications from "../notifications.js";
import type * as pdp from "../pdp.js";
import type * as pdpReport from "../pdpReport.js";
import type * as plannerPricing from "../plannerPricing.js";
import type * as planningLoads from "../planningLoads.js";
import type * as rateSheetFields from "../rateSheetFields.js";
import type * as rateSheets from "../rateSheets.js";
import type * as recipients from "../recipients.js";
import type * as regionFields from "../regionFields.js";
import type * as resetFlags from "../resetFlags.js";
import type * as routes from "../routes.js";
import type * as seed from "../seed.js";
import type * as settings from "../settings.js";
import type * as subcontractors from "../subcontractors.js";
import type * as tariffPricing from "../tariffPricing.js";
import type * as tasks from "../tasks.js";
import type * as templates_TransportReport from "../templates/TransportReport.js";
import type * as trailerRenewals from "../trailerRenewals.js";
import type * as trailerSwaps from "../trailerSwaps.js";
import type * as trailers from "../trailers.js";
import type * as truckRenewals from "../truckRenewals.js";
import type * as trucks from "../trucks.js";
import type * as userRegionAssignments from "../userRegionAssignments.js";
import type * as userSessions from "../userSessions.js";
import type * as users from "../users.js";
import type * as utils from "../utils.js";
import type * as vehicleLicences from "../vehicleLicences.js";
import type * as webPush from "../webPush.js";
import type * as webPushSubscriptions from "../webPushSubscriptions.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  adminSettings: typeof adminSettings;
  agentDevelopment: typeof agentDevelopment;
  ai: typeof ai;
  assistantCapture: typeof assistantCapture;
  assistantCeramics: typeof assistantCeramics;
  assistantFields: typeof assistantFields;
  assistantGemini: typeof assistantGemini;
  assistantKnowledge: typeof assistantKnowledge;
  assistantOperators: typeof assistantOperators;
  assistantReports: typeof assistantReports;
  assistantVoice: typeof assistantVoice;
  attachments: typeof attachments;
  backfillRegion: typeof backfillRegion;
  backfillStatus: typeof backfillStatus;
  birthdays: typeof birthdays;
  captureCommands: typeof captureCommands;
  ceramicBilling: typeof ceramicBilling;
  ceramicBillingFields: typeof ceramicBillingFields;
  ceramicPlanning: typeof ceramicPlanning;
  ceramicRegionMigration: typeof ceramicRegionMigration;
  ceramicTiles: typeof ceramicTiles;
  ceramicTilesFields: typeof ceramicTilesFields;
  ceramicTilesMobile: typeof ceramicTilesMobile;
  cleanupTrailerSwaps: typeof cleanupTrailerSwaps;
  cleanup_trucks: typeof cleanup_trucks;
  crons: typeof crons;
  customerAdjustmentFields: typeof customerAdjustmentFields;
  customerImport: typeof customerImport;
  customerImportRules: typeof customerImportRules;
  customerValidation: typeof customerValidation;
  customers: typeof customers;
  dailyAvailability: typeof dailyAvailability;
  dailyOps: typeof dailyOps;
  dailyRoutes: typeof dailyRoutes;
  damageLogs: typeof damageLogs;
  dashboard: typeof dashboard;
  dataImport: typeof dataImport;
  displaySettings: typeof displaySettings;
  driverPhoneFields: typeof driverPhoneFields;
  driverPhonebook: typeof driverPhonebook;
  drivers: typeof drivers;
  emailTemplates: typeof emailTemplates;
  emails: typeof emails;
  fleet: typeof fleet;
  fleetImport: typeof fleetImport;
  fleetSetup: typeof fleetSetup;
  fleetStatus: typeof fleetStatus;
  fuelPriceFields: typeof fuelPriceFields;
  fuelPrices: typeof fuelPrices;
  health: typeof health;
  http: typeof http;
  invoices: typeof invoices;
  "lib/driverContactAccess": typeof lib_driverContactAccess;
  migrations: typeof migrations;
  myDay: typeof myDay;
  notifications: typeof notifications;
  pdp: typeof pdp;
  pdpReport: typeof pdpReport;
  plannerPricing: typeof plannerPricing;
  planningLoads: typeof planningLoads;
  rateSheetFields: typeof rateSheetFields;
  rateSheets: typeof rateSheets;
  recipients: typeof recipients;
  regionFields: typeof regionFields;
  resetFlags: typeof resetFlags;
  routes: typeof routes;
  seed: typeof seed;
  settings: typeof settings;
  subcontractors: typeof subcontractors;
  tariffPricing: typeof tariffPricing;
  tasks: typeof tasks;
  "templates/TransportReport": typeof templates_TransportReport;
  trailerRenewals: typeof trailerRenewals;
  trailerSwaps: typeof trailerSwaps;
  trailers: typeof trailers;
  truckRenewals: typeof truckRenewals;
  trucks: typeof trucks;
  userRegionAssignments: typeof userRegionAssignments;
  userSessions: typeof userSessions;
  users: typeof users;
  utils: typeof utils;
  vehicleLicences: typeof vehicleLicences;
  webPush: typeof webPush;
  webPushSubscriptions: typeof webPushSubscriptions;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
