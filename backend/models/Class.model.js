"use strict";

const mongoose = require("mongoose");
const tenantScope = require("./plugins/tenantScope");

const classSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Class name is required"],
      trim: true,
      maxlength: [50, "Class name cannot exceed 50 characters"],
    },
    section: {
      type: String,
      required: [true, "Section is required"],
      trim: true,
      maxlength: [20, "Section cannot exceed 20 characters"],
    },
    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademicSession",
      required: [true, "Academic session is required"],
    },
    // Optional text label — just for display on reports/printouts
    teacherLabel: {
      type: String,
      trim: true,
      maxlength: [100],
      default: "",
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500],
      default: "",
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true, versionKey: false },
);

// Unique constraint: name + section + session
classSchema.index({ name: 1, section: 1, session: 1 }, { unique: true });
classSchema.index({ session: 1, isArchived: 1 });

classSchema.virtual("fullName").get(function () {
  return `${this.name} - ${this.section}`;
});

classSchema.set("toJSON", { virtuals: true });
classSchema.set("toObject", { virtuals: true });

// Every record belongs to one school; queries are limited to the active school.
classSchema.plugin(tenantScope);

module.exports = mongoose.model("Class", classSchema);
