"use strict";

const mongoose = require("mongoose");

// One payment received from a school (entered by the platform owner). Never
// deleted: a mistaken entry is voided with a reason so the ledger stays honest.
const schoolPaymentSchema = new mongoose.Schema(
  {
    school: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true, index: true },
    receiptNo: { type: String, required: true, unique: true },
    date: { type: Date, required: true },
    amount: { type: Number, required: true, min: 0.01, max: 1e9 },
    mode: { type: String, enum: ["cash", "upi", "bank", "cheque", "other"], default: "cash" },
    reference: { type: String, trim: true, maxlength: 80, default: "" }, // UPI ref / cheque no.
    periodFrom: { type: Date, default: null },
    periodTo: { type: Date, default: null },
    note: { type: String, trim: true, maxlength: 300, default: "" },
    voided: { type: Boolean, default: false },
    voidReason: { type: String, trim: true, maxlength: 200, default: "" },
    voidedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Owner", default: null },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true, versionKey: false },
);

module.exports = mongoose.model("SchoolPayment", schoolPaymentSchema);
