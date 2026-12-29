import { defineSchema, defineTable } from "convex/server";
import {v} from "convex/values";
export default defineSchema({
  auctions: defineTable({owner:v.string(), participantCount:v.number(), invitesIssued:v.number(), labRuns:v.number(), title:v.string(), state:v.union(v.literal("open"),v.literal("closed"),v.literal("settled")), closesAt:v.number(), retainUntil:v.number(), floor:v.number(), topBid:v.number(), winner:v.optional(v.string()), bidCount:v.number(), seq:v.number(), testOnly:v.boolean()}).index("by_owner",["owner"]),
  invites: defineTable({auction:v.id("auctions"), tokenHash:v.string(), expiresAt:v.number(), used:v.boolean()}).index("by_auction_hash",["auction","tokenHash"]),
  participants: defineTable({auction:v.id("auctions"), token:v.string(), label:v.string(), challenge:v.number(), verified:v.boolean(), attempts:v.number(), windowStart:v.number(), windowCount:v.number()}).index("by_auction_token",["auction","token"]),
  bids: defineTable({auction:v.id("auctions"), participant:v.string(), label:v.string(), amount:v.number(), requestId:v.string(), seq:v.number(), at:v.number()}).index("by_auction_seq",["auction","seq"]),
  requests: defineTable({auction:v.id("auctions"), participant:v.string(), requestId:v.string(), amount:v.number(), status:v.string(), seq:v.optional(v.number())}).index("by_key",["auction","participant","requestId"]),
  audit: defineTable({auction:v.id("auctions"), seq:v.number(), at:v.number(), kind:v.string(), message:v.string()}).index("by_auction_seq",["auction","seq"]),
  budgets: defineTable({key:v.string(),windowStart:v.number(),count:v.number()}).index("by_key",["key"]),
  orders: defineTable({auction:v.id("auctions"), winner:v.string(), amount:v.number(), state:v.literal("simulated"), paymentKey:v.string(), createdAt:v.number()}).index("by_auction",["auction"]),
});
