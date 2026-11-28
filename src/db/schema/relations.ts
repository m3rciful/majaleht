import { relations } from "drizzle-orm";
import { announcements } from "./announcements";
import {
  apartments,
  buildingRoles,
  buildingRules,
  buildings,
  staircases,
} from "./buildings";
import { apartmentMembers, memberPermissions } from "./members";
import { meters } from "./meters";
import { users } from "./users";

// Relations for Drizzle's query API (db.query.buildings.findFirst({ with })).
// They do not change the database; foreign keys live in the table files.

export const usersRelations = relations(users, ({ many }) => ({
  buildingRoles: many(buildingRoles, { relationName: "roleUser" }),
  memberships: many(apartmentMembers, { relationName: "memberUser" }),
}));

export const buildingsRelations = relations(buildings, ({ one, many }) => ({
  rules: one(buildingRules),
  staircases: many(staircases),
  apartments: many(apartments),
  roles: many(buildingRoles),
  announcements: many(announcements),
}));

export const buildingRulesRelations = relations(buildingRules, ({ one }) => ({
  building: one(buildings, {
    fields: [buildingRules.buildingId],
    references: [buildings.id],
  }),
}));

export const staircasesRelations = relations(staircases, ({ one, many }) => ({
  building: one(buildings, {
    fields: [staircases.buildingId],
    references: [buildings.id],
  }),
  apartments: many(apartments),
}));

export const apartmentsRelations = relations(apartments, ({ one, many }) => ({
  building: one(buildings, {
    fields: [apartments.buildingId],
    references: [buildings.id],
  }),
  staircase: one(staircases, {
    fields: [apartments.staircaseId],
    references: [staircases.id],
  }),
  members: many(apartmentMembers),
  meters: many(meters),
}));

export const buildingRolesRelations = relations(buildingRoles, ({ one }) => ({
  building: one(buildings, {
    fields: [buildingRoles.buildingId],
    references: [buildings.id],
  }),
  user: one(users, {
    fields: [buildingRoles.userId],
    references: [users.id],
    relationName: "roleUser",
  }),
}));

export const apartmentMembersRelations = relations(
  apartmentMembers,
  ({ one, many }) => ({
    apartment: one(apartments, {
      fields: [apartmentMembers.apartmentId],
      references: [apartments.id],
    }),
    user: one(users, {
      fields: [apartmentMembers.userId],
      references: [users.id],
      relationName: "memberUser",
    }),
    permissions: many(memberPermissions),
  }),
);

export const memberPermissionsRelations = relations(
  memberPermissions,
  ({ one }) => ({
    member: one(apartmentMembers, {
      fields: [memberPermissions.memberId],
      references: [apartmentMembers.id],
    }),
  }),
);

export const metersRelations = relations(meters, ({ one }) => ({
  apartment: one(apartments, {
    fields: [meters.apartmentId],
    references: [apartments.id],
  }),
}));

export const announcementsRelations = relations(announcements, ({ one }) => ({
  building: one(buildings, {
    fields: [announcements.buildingId],
    references: [buildings.id],
  }),
  staircase: one(staircases, {
    fields: [announcements.staircaseId],
    references: [staircases.id],
  }),
  author: one(users, {
    fields: [announcements.authorId],
    references: [users.id],
  }),
}));
