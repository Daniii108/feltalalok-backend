const mongoose = require('mongoose');
const { getMongoConnection } = require('../config/database');

const options = {
  versionKey: false,
  strict: 'throw',
  autoIndex: false,
  autoCreate: false,
  bufferCommands: false,
};
function codeField() {
  return { type: Number, required: true, min: 1, validate: Number.isSafeInteger };
}

function nameField() {
  return { type: String, required: true, trim: true, maxlength: 300 };
}

function yearField() {
  return {
    type: Number,
    required: true,
    min: 1,
    validate: value => Number.isInteger(value) && value <= new Date().getFullYear(),
  };
}

const kutatoSchema = new mongoose.Schema({
  fkod: codeField(),
  nev: nameField(),
  szul: yearField(),
  meghal: {
    type: Number,
    default: null,
    validate: {
      validator(value) {
        return value === null || (Number.isInteger(value) && value >= this.get('szul') && value <= new Date().getFullYear());
      },
      message: 'Death year must be null or between birth year and the current year.',
    },
  },
  _linkVersion: { type: Number, select: false },
}, options);
kutatoSchema.index({ fkod: 1 }, { unique: true });

const talalmanySchema = new mongoose.Schema({
  tkod: codeField(),
  talnev: nameField(),
  _linkVersion: { type: Number, select: false },
}, options);
talalmanySchema.index({ tkod: 1 }, { unique: true });

const kapcsolSchema = new mongoose.Schema({ tkod: codeField(), fkod: codeField() }, options);
kapcsolSchema.index({ tkod: 1, fkod: 1 }, { unique: true });

const felhasznaloSchema = new mongoose.Schema({
  username: { type: String, required: true, trim: true, lowercase: true, match: /^[a-z0-9_-]{3,32}$/ },
  passwordHash: { type: String, required: true, select: false },
  admim: { type: Boolean, default: false },
  createdAt: Date,
}, options);
felhasznaloSchema.index({ username: 1 }, { unique: true });

// Explicit collection names prevent Mongoose pluralization from changing storage.
function defineModels(connection) {
  return {
    kutato: connection.models.Kutato || connection.model('Kutato', kutatoSchema, 'kutato'),
    talalmany: connection.models.Talalmany || connection.model('Talalmany', talalmanySchema, 'talalmany'),
    kapcsol: connection.models.Kapcsol || connection.model('Kapcsol', kapcsolSchema, 'kapcsol'),
    felhasznalok: connection.models.Felhasznalo || connection.model('Felhasznalo', felhasznaloSchema, 'felhasznalok'),
  };
}

async function getModels() {
  return defineModels(await getMongoConnection());
}

module.exports = { defineModels, getModels };
