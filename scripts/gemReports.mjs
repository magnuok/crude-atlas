/**
 * Production reported to national and state regulators, put in place of GEM's estimates: one function per source, each
 * null when the source cannot be read (GEM's estimates are kept), with the note its fields get.
 */
import { isIdle } from './idleFields.mjs';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { dataDir, labelPoint, round, titleCase } from './lib.mjs';
import { aerFields, approvalOf, oilSands } from './aer.mjs';
import { anhFields, anhProduction } from './anh.mjs';
import { operatorName as rrcOperatorName, rrcFields, rrcProduction } from './rrc.mjs';
import { bcFields, bcProduction } from './bcer.mjs';
import { senerFields, senerProduction } from './sener.mjs';
import { meeiFields, meeiProduction } from './meei.mjs';
import { eitiFields, eitiProduction } from './eiti.mjs';
import { petrinexFields, petrinexProduction } from './petrinex.mjs';
import { wellFields } from './statewells.mjs';
import { ndicProduction } from './ndic.mjs';
import { gotechProduction, nmFieldKey } from './gotech.mjs';
import { alaskaGasPlan } from './alaskaGas.mjs';
import { log, why } from './gemFeeds.mjs';
import { fieldName, splitCountries } from './gemText.mjs';

const THIS_YEAR = new Date().getUTCFullYear();
const BBL_PER_SM3 = 6.2898;

/** Canada: what the AER's oil sands reports change in GEM's units (aerFields) – null when the AER cannot be read. */
export async function canadaOilSands(units) {
  let plan;
  try {
    plan = aerFields(await oilSands({ log }), units.map((f) => f.properties));
  } catch (e) {
    log(`WARNING AER oil sands reports not read (${why(e)}) – Canada keeps GEM's estimates and has no oil sands mines`);
    return null;
  }
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  log(`AER: ${plan.insitu.size} in-situ units with reported production (${kbd([...plan.insitu.values()].reduce((t, x) => t + x.last12, 0))} kb/d, to ${[...plan.insitu.values()][0]?.to}), ${plan.mines.length} mines (${kbd(plan.mines.reduce((t, m) => t + m.last12, 0))} kb/d, to ${plan.mines[0]?.to}) replacing ${plan.replaced.size} GEM units`);
  if (plan.unknownMines.length) log(`WARNING AER mines missing from MINES in aer.mjs, left out: ${plan.unknownMines.map((m) => `${m.facility} ${m.name}`).join(', ')}`);
  const left = plan.unmatched.filter((s) => s.kbd >= 0.5).sort((a, b) => b.kbd - a.kbd);
  if (left.length) log(`AER: ${left.length} in-situ schemes have no GEM unit (placed from Petrinex below, else left out) – ${Math.round(left.reduce((t, s) => t + s.kbd, 0))} kb/d: ${left.slice(0, 6).map((s) => `${s.name} ${s.approval} ${Math.round(s.kbd)}`).join(', ')}`);
  return plan;
}

/** Colombia: what the ANH's production per field changes in GEM's units (anhFields) – null when the ANH cannot be read. */
export async function colombiaProduction(units) {
  const colombian = units.filter((f) => splitCountries(f.properties.CountriesOrAreas).includes('Colombia')).map((f) => f.properties);
  let plan;
  try {
    plan = anhFields(await anhProduction({ log }), colombian);
  } catch (e) {
    log(`WARNING ANH production not read (${why(e)}) – Colombia keeps GEM's estimates`);
    return null;
  }
  const rep = [...plan.reported.values()];
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  log(`ANH: ${plan.reported.size} of ${colombian.length} Colombian units matched, to ${plan.to}: ${kbd(rep.reduce((t, r) => t + r.oil12, 0))} kb/d oil, ${round(rep.reduce((t, r) => t + r.gas12, 0), 2)} bcm/y gas over the last 12 months`);
  const left = plan.unmatched.filter((u) => u.bpd >= 1 || u.mmcfd >= 0.5).sort((a, b) => b.bpd - a.bpd);
  if (left.length) log(`ANH: ${left.length} fields have no GEM unit (no location) and are left out – ${Math.round(left.reduce((t, u) => t + u.bpd, 0) / 1000)} kb/d oil, ${Math.round(left.reduce((t, u) => t + u.mmcfd, 0))} MMcf/d gas: ${left.slice(0, 8).map((u) => `${u.field} ${Math.round(u.bpd)}`).join(', ')}`);
  return plan;
}

const monthsBetween = (a, b) => (b.y - a.y) * 12 + b.m - a.m;

/**
 * A field a regulator no longer reports production for (`r`: { monthly, to }): suspended for up to three years,
 * then shut down; null when it reports none at all.
 */
export function stoppedStatus(r) {
  const last = r.monthly.filter((x) => x.oe > 0).at(-1);
  if (!last) return null;
  const [y, m] = r.to.split('-').map(Number);
  return monthsBetween(last, { y, m }) <= 36 ? 'Production suspended' : 'Shut down';
}

export function anhNote(r) {
  if (!r.rows.length) return 'The Agencia Nacional de Hidrocarburos reports this production under the fields and municipalities GEM also lists on their own – they carry it on the map, so it is not counted here as well.';
  const first = r.monthly.find((x) => x.oe > 0);
  const fields = [...new Set(r.rows.map((x) => titleCase(x.field)))].join(', ');
  return `Production is reported monthly to the Agencia Nacional de Hidrocarburos (ANH, "producción fiscalizada" of ${fields}${first ? `, from ${first.y}` : ''} to ${r.to}) – not an estimate. Gas is the fiscalised volume, including gas re-injected or used on site.`;
}

/** Texas: what the RRC's production per lease changes in GEM's Texas units (rrcFields) – null when the RRC cannot be read. */
export async function texasProduction(units) {
  const texan = units.filter((f) => f.properties['StartState/Province'] === 'Texas').map((f) => f.properties);
  let plan;
  try {
    plan = rrcFields(await rrcProduction({ log }), texan);
  } catch (e) {
    log(`WARNING RRC production not read (${why(e)}) – Texas keeps GEM's estimates`);
    return null;
  }
  const rep = [...plan.reported.values()];
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  const own = rep.filter((r) => r.mode === 'unit');
  log(`RRC: ${plan.reported.size} of ${texan.length} Texas units matched (dump ${plan.dump}, to ${plan.to}): operator units ${kbd(own.reduce((t, r) => t + r.oil12, 0))} kb/d oil and condensate, ${round(own.reduce((t, r) => t + r.gas12, 0), 1)} bcm/y gas; ${rep.filter((r) => r.mode !== 'unit').map((r) => `${r.fields.length > 2 ? 'play' : r.fields[0]} (${r.mode}) ${kbd(r.oil12)} kb/d`).join(', ')}`);
  if (plan.unmatched.length) log(`RRC: ${plan.unmatched.length} Texas units keep GEM's estimate – ${plan.unmatched.slice(0, 8).map((u) => `${u.unit.PipelineName} (${u.why})`).join(', ')}`);
  log(`RRC: leases no GEM unit covers (no location) are left out – ${kbd(plan.left.oil12)} kb/d oil and condensate, ${plan.left.gas12} bcm/y gas`);
  return plan;
}

export function rrcNote(r) {
  const first = r.monthly.find((x) => x.oe > 0);
  const what = r.mode === 'unit'
    ? `the leases ${r.operator ? rrcOperatorName(r.operator) : 'this operator'} operates in ${r.fields.map(titleCase).join(', ')}`
    : r.mode === 'all'
    ? `all ${r.operators} operators' leases in ${r.fields.map(titleCase).join(', ')} (the operator units in it are shown as its parts)`
    : `the leases in ${r.fields.length} Eagle Ford fields that none of the operator units shown here covers (${r.operators} operators)`;
  return `Production is reported monthly to the Railroad Commission of Texas (${what}${first ? `, from ${first.y}` : ''} to ${r.to}) – not an estimate. Oil includes condensate; gas is gas-well and casinghead gas as produced.`;
}

/** Mexico: what SENER's production per well changes in GEM's Mexican units (senerFields) – null without SENER's CSVs. */
export async function mexicoProduction(units) {
  const mexican = units.filter((f) => splitCountries(f.properties.CountriesOrAreas).includes('Mexico')).map((f) => f.properties);
  let plan;
  try {
    const prod = await senerProduction({ log });
    plan = { ...senerFields(prod.rows, mexican), files: prod.files };
  } catch (e) {
    log(`WARNING SENER production not read (${why(e)}) – Mexico keeps GEM's estimates`);
    return null;
  }
  const rep = [...plan.reported.values()];
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  log(`SENER: ${rep.filter((r) => r.rows.length).length} of ${mexican.length} Mexican units matched (${plan.files.length} CSVs, ${plan.months} months to ${plan.to}): ${kbd(rep.reduce((t, r) => t + r.oil12, 0))} kb/d oil and condensate, ${round(rep.reduce((t, r) => t + r.gas12, 0), 1)} bcm/y gas`);
  const left = plan.unmatched.filter((u) => u.bpd >= 1 || u.mmcfd >= 0.1).sort((a, b) => b.bpd - a.bpd);
  if (left.length) log(`SENER: ${left.length} fields have no GEM unit (no location) and are left out – ${Math.round(left.reduce((t, u) => t + u.bpd, 0) / 1000)} kb/d oil and condensate, ${Math.round(left.reduce((t, u) => t + u.mmcfd, 0))} MMcf/d gas: ${left.slice(0, 8).map((u) => `${u.field} ${Math.round(u.bpd)}`).join(', ')}`);
  return plan;
}

export function senerNote(r) {
  if (!r.rows.length && r.listed) return 'SENER reports this field once; its production is on the other unit Global Energy Monitor lists under the same name, so it is not counted here as well.';
  if (!r.rows.length) return `SENER reports no well under this field name (monthly production per well, to ${r.to}): its production, if any, is reported under a neighbouring field and counted there. Global Energy Monitor's annual estimate is not used, so it is not counted twice.`;
  const first = r.monthly.find((x) => x.oe > 0);
  const wells = new Set(r.rows.map((x) => x.well)).size;
  const scaled = r.months < 12 ? ` The annual figures scale the ${r.months} months SENER has published so far to a year.` : '';
  return `Production is reported monthly to the Secretaría de Energía (SENER) for ${wells} wells under ${r.contracts.join(', ')}${first ? `, from ${first.y}-${String(first.m).padStart(2, '0')}` : ''} to ${r.to} – not an estimate. Gas is associated and non-associated gas as produced.${scaled}`;
}

/** Trinidad and Tobago: what the MEEI's production per company changes in GEM's units (meeiFields) – null without the bulletins. */
export async function trinidadProduction(units) {
  const tt = units.filter((f) => splitCountries(f.properties.CountriesOrAreas).includes('Trinidad and Tobago')).map((f) => f.properties);
  const views = tt.map((p) => ({ p, name: fieldName(p.PipelineName), operator: p.Operator || p.Parent || '', hc: p.FuelType || '', oil: Number(p.ProdOil) || 0, gas: Number(p.ProdGas) || 0, idle: isIdle(p.Status) }));
  let plan;
  try {
    const prod = await meeiProduction({ log });
    plan = { ...meeiFields(prod, views), files: prod.files };
  } catch (e) {
    log(`WARNING MEEI production not read (${why(e)}) – Trinidad and Tobago keeps GEM's estimates`);
    return null;
  }
  plan.reported = new Map([...plan.reported].map(([v, r]) => [v.p, v.idle ? { ...r, idle: v.p.Status } : r]));
  const rep = [...plan.reported.values()];
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  log(`MEEI: ${rep.filter((r) => r.last12 > 0).length} of ${tt.length} units of Trinidad and Tobago get production (${plan.files.join(', ')}; ${plan.months} months to ${plan.to}): ${kbd(rep.reduce((t, r) => t + r.oil12, 0))} kb/d oil and condensate, ${round(rep.reduce((t, r) => t + r.gas12, 0), 1)} bcm/y gas`);
  const left = plan.unmatched.filter((u) => u.bpd >= 1 || u.mmcfd >= 0.5).sort((a, b) => b.bpd + b.mmcfd * 172 - a.bpd - a.mmcfd * 172);
  if (left.length) log(`MEEI: companies without a GEM unit are left out – ${Math.round(left.reduce((t, u) => t + u.bpd, 0) / 1000)} kb/d oil, ${Math.round(left.reduce((t, u) => t + u.mmcfd, 0))} MMcf/d gas: ${left.slice(0, 10).map((u) => `${u.company} ${Math.round(u.bpd)} bbl/d ${Math.round(u.mmcfd)} MMcf/d`).join(', ')}`);
  return plan;
}

export function meeiNote(r) {
  const scaled = r.months < 12 ? ` The annual figures scale the ${r.months} months published so far to a year.` : '';
  if (!r.companies.length) return `The Ministry of Energy and Energy Industries reports production per company, monthly to ${r.to}; none of it is attributed to this unit (${r.idle ? `Global Energy Monitor lists it as ${r.idle}` : 'no company reporting production operates it'}). Global Energy Monitor's estimate is not used, so the country's production is not counted twice.`;
  const pct = (v) => `${Math.round(v * 100)} %`;
  const parts = r.companies.map((c) => `${c.company}: ${[c.oilShare > 0 ? `${pct(c.oilShare)} of its oil` : '', c.gasShare > 0 ? `${pct(c.gasShare)} of its gas` : ''].filter(Boolean).join(', ')}`);
  return `Production is reported monthly per company to the Ministry of Energy and Energy Industries of Trinidad and Tobago (Consolidated Monthly Bulletins, to ${r.to}), not per field. This unit is given a share of its operator's reported volumes (${parts.join('; ')}), in proportion to Global Energy Monitor's estimates for the operator's fields (a field without one counts as the operator's average field) – the operator's total is the reported one, the split between its fields is an approximation.${scaled} Source: Ministry of Energy and Energy Industries, Trinidad and Tobago.`;
}

/** A country's production today from the EIA's countries.json (the published one, else the staged one): { oil: MSm³/y crude, gas: GSm³/y, year } or null. */
function eiaTotals(iso3) {
  for (const file of [path.resolve('public/data/countries.json'), dataDir('countries.json')]) {
    if (!existsSync(file)) continue;
    const c = JSON.parse(readFileSync(file, 'utf8')).countries?.find((x) => x.code === iso3);
    if (c?.crudeKbd > 0) return { oil: (c.crudeKbd * 1000 * 365) / BBL_PER_SM3 / 1e6, gas: c.gasBcm || 0, year: c.crudeYear, crudeKbd: c.crudeKbd, gasYear: c.gasYear };
  }
  return null;
}

/**
 * Countries whose GEM oil estimates are mostly from before a collapse in production, with no field data to replace
 * them: the estimates older than `staleBefore` are scaled down (never up) so that the country's fields add up to the
 * EIA's crude oil production today; newer estimates are kept. Gas is left as GEM has it.
 */
const EIA_CALIBRATED = {
  Venezuela: { iso3: 'VEN', staleBefore: 2019, why: 'from before the collapse of Venezuela\'s production after 2015' },
  Libya: { iso3: 'LBY', staleBefore: 2021, why: 'from before the end of Libya\'s outages of 2011–2020' },
  'South Sudan': { iso3: 'SSD', staleBefore: 2024, why: 'from before the 2013 war or the rupture of the export pipeline through Sudan in 2024' },
  Yemen: { iso3: 'YEM', staleBefore: 2015, why: 'from before the war that has stopped most of Yemen\'s production since 2015' },
};

export const calOf = (cal, p) => (cal && p.CountriesOrAreas ? cal.get(p.CountriesOrAreas) ?? null : null);

/** country → { factor, staleBefore, why, year, crudeKbd } for the EIA_CALIBRATED countries in the region (single-country units only). */
export function eiaCalibration(units, countryNames) {
  const out = new Map();
  for (const [country, c] of Object.entries(EIA_CALIBRATED)) {
    if (!countryNames.includes(country)) continue;
    const eia = eiaTotals(c.iso3);
    if (!eia) { log(`WARNING ${country}: no EIA total – GEM's estimates kept`); continue; }
    let stale = 0, recent = 0;
    const seen = new Set();
    for (const { properties: p } of units) {
      if (p.CountriesOrAreas !== country || (p.ProjectID && seen.has(p.ProjectID))) continue;
      seen.add(p.ProjectID);
      const y = Number(p.ProdOilYear) || 0;
      if (!(p.ProdOil > 0) || !y || y > THIS_YEAR) continue;
      if (y < c.staleBefore) stale += p.ProdOil / BBL_PER_SM3; else recent += p.ProdOil / BBL_PER_SM3;
    }
    const factor = stale > 0 ? Math.min(1, Math.max(0, (eia.oil - recent) / stale)) : 1;
    const kbd = (v) => Math.round((v * 1e6 * BBL_PER_SM3) / 365 / 1000);
    log(`${country}: GEM oil estimates from before ${c.staleBefore} (${kbd(stale)} kb/d) scaled by ${round(factor, 3)} – with the newer ones (${kbd(recent)} kb/d) the fields add up to the EIA's ${Math.round(eia.crudeKbd)} kb/d crude (${eia.year})`);
    out.set(country, { ...c, factor: round(factor, 4), year: eia.year, crudeKbd: Math.round(eia.crudeKbd) });
  }
  return out.size ? out : null;
}

/** What to scale the gas of Alaska's North Slope by (alaskaGas.mjs), keyed by the units' properties; null when nothing. */
export function northSlopeGas(units) {
  const seen = new Set();
  const list = [];
  for (const f of units) {
    const p = f.properties;
    if (!f.geometry || (p.ProjectID && seen.has(p.ProjectID))) continue;
    if (p.ProjectID) seen.add(p.ProjectID);
    const y = Number(p.ProdGasYear) || 0;
    if (!(p.ProdGas > 0) || !y || y > THIS_YEAR) continue;
    list.push({ key: p, lat: labelPoint(f.geometry)[1], gas: p.ProdGas / 1000 });
  }
  const plan = alaskaGasPlan(list);
  if (plan) log(`Alaska: the North Slope's gas (${round(plan.slope, 1)} bcm/y gross, ${plan.keys.size} fields) scaled by ${round(plan.factor, 3)} – with Cook Inlet (${round(plan.south, 1)} bcm) the state adds up to the EIA's marketed production`);
  else log('WARNING Alaska: no gas on the North Slope to scale – GEM\'s estimates kept');
  return plan;
}

export function calNote(c, oilYear) {
  if (!c || !oilYear || oilYear >= c.staleBefore) return '';
  return ` The oil estimate is ${c.why} and is scaled by ${c.factor} here, so that the country's fields add up to its crude oil production in ${c.year} as the EIA reports it (${c.crudeKbd} kb/d) – the field's own figure today is not known; GEM's estimates from ${c.staleBefore} on are not scaled.`;
}

/** Angola: the country's production spread over its blocks as the EITI reports them (eitiFields) – null without the EITI database. */
export async function angolaProduction(units) {
  const ao = units.filter((f) => splitCountries(f.properties.CountriesOrAreas).includes('Angola')).map((f) => f.properties);
  const views = ao.map((p) => {
    const oilYear = Number(p.ProdOilYear) || 0, gasYear = Number(p.ProdGasYear) || 0;
    return { p, name: p.PipelineName, owners: p.Owner || '', status: p.Status || '', oil: p.ProdOil > 0 && oilYear <= THIS_YEAR ? p.ProdOil / BBL_PER_SM3 : 0, gas: p.ProdGas > 0 && gasYear <= THIS_YEAR ? p.ProdGas / 1000 : 0 };
  });
  let plan;
  try {
    const prod = await eitiProduction('Angola', { log });
    if (!prod.year) throw new Error('no crude oil production in the EITI database');
    const totals = eiaTotals('AGO');
    if (!totals) log('EITI: no EIA total for Angola (countries.json) – the EITI year\'s volumes are used as they are');
    plan = eitiFields({ country: 'Angola', ...prod }, views, totals);
    plan.totals = totals;
  } catch (e) {
    log(`WARNING EITI production not read (${why(e)}) – Angola keeps GEM's estimates`);
    return null;
  }
  plan.reported = new Map([...plan.reported].map(([v, r]) => [v.p, r]));
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  const blocks = [...plan.blocks.values()];
  log(`EITI: ${plan.blocks.size} Angolan blocks (EITI ${plan.year}${plan.scaled ? `, scaled to the EIA's ${plan.totals.year}: oil ×${plan.factor.oil}, gas ×${plan.factor.gas}` : ''}) over ${[...plan.reported.values()].filter((r) => r.last12 > 0).length} of ${ao.length} units: ${kbd(blocks.reduce((t, b) => t + b.oil, 0))} kb/d oil, ${round(blocks.reduce((t, b) => t + b.gas, 0), 1)} bcm/y gas`);
  if (plan.unmatched.length) log(`EITI: blocks without a GEM unit are left out – ${plan.unmatched.map((b) => `${b.name} ${kbd(b.oil)} kb/d`).join(', ')}`);
  const kept = ao.filter((p) => !plan.reported.has(p) && (Number(p.ProdOil) > 0 || Number(p.ProdGas) > 0));
  if (kept.length) log(`EITI: ${kept.length} units outside the EITI's blocks keep GEM's estimates: ${kept.map((p) => fieldName(p.PipelineName)).join(', ')}`);
  return plan;
}

export function eitiNote(r) {
  const level = r.scaled
    ? `Angola's crude oil and gas production in ${r.to.slice(0, 4)} (EIA) spread over the blocks in the proportions the EITI reports for ${r.eitiYear}`
    : `the production the EITI reports for the block in ${r.eitiYear}`;
  if (r.role === 'project') return `Production is ${level}. Block ${r.block} is carried by the producing fields Global Energy Monitor lists inside it, so the block as a whole is not counted again.`;
  if (r.role === 'idle') return `Production is ${level}; this unit of Block ${r.block} is not producing, so it gets none of it. Global Energy Monitor's estimate is not used.`;
  return `Production is ${level} – Block ${r.block} as a whole follows the EITI (Extractive Industries Transparency Initiative, Angola's EITI reports); this unit gets ${Math.round(r.share * 100)} % of the block, in proportion to Global Energy Monitor's estimates for the block's producing fields (a field without one counts as the block's average field), so the split inside the block is an approximation. Annual figures shown as a flat monthly profile. Source: EITI.`;
}

/** British Columbia: the BCER's field areas with their production (bcFields) – null when the BCER cannot be read. */
export async function britishColumbia() {
  let fields;
  try {
    const d = await bcProduction({ log });
    fields = bcFields(d.areas, d);
  } catch (e) {
    log(`WARNING BCER production not read (${why(e)}) – no fields in British Columbia`);
    return null;
  }
  const producing = fields.filter((f) => f.oe12 > 0);
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  log(`BCER: ${fields.length} field areas (${producing.length} producing, to ${fields[0]?.to}): ${round(producing.reduce((t, f) => t + f.gas12, 0), 1)} bcm/y gas, ${kbd(producing.reduce((t, f) => t + f.oil12 + f.cond12, 0))} kb/d oil and condensate; ${fields.filter((f) => !f.outline).length} without an outline (placed at their wells)`);
  return { fields, to: fields[0]?.to };
}

/** Alberta and Saskatchewan: Petrinex's batteries in GEM's outlines and the oil sands schemes without a GEM unit (petrinexFields) – null without Petrinex. */
export async function prairieProduction(units, aer) {
  // every GEM unit there but the oil sands ones the AER reports (mines, and in-situ schemes by approval number)
  const prairie = units.filter((f) => /alberta|saskatchewan/i.test(f.properties['StartState/Province'] ?? '') && f.geometry && !aer?.replaced.has(f.properties) && !approvalOf(f.properties.PipelineName));
  const views = prairie.map((f) => ({ p: f.properties, name: f.properties.PipelineName, geometry: f.geometry }));
  let plan;
  try {
    const prod = await petrinexProduction({ log });
    // GEM's in-situ units the AER does not report keep GEM's estimate: their operators' batteries are theirs
    const gemOnly = units.filter((f) => approvalOf(f.properties.PipelineName) && !aer?.insitu.has(f.properties)).map((f) => ({ name: '', operator: f.properties.Operator || '' }));
    const schemes = { matched: [...[...(aer?.insitu.values() ?? [])].map((x) => x.scheme), ...gemOnly], unmatched: aer?.unmatched ?? [] };
    plan = petrinexFields(prod, views, schemes);
  } catch (e) {
    log(`WARNING Petrinex production not read (${why(e)}) – Alberta and Saskatchewan keep GEM's estimates`);
    return null;
  }
  plan.reported = new Map([...plan.reported].map(([v, r]) => [v.p, r]));
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  for (const prov of ['Alberta', 'Saskatchewan']) {
    const rep = prairie.filter((f) => f.properties['StartState/Province'].includes(prov)).map((f) => plan.reported.get(f.properties));
    log(`Petrinex: ${rep.filter((r) => r.last12 > 0).length} of ${rep.length} GEM fields in ${prov} get production (to ${plan.to}): ${kbd(rep.reduce((t, r) => t + r.oil12, 0))} kb/d oil and condensate, ${round(rep.reduce((t, r) => t + r.gas12, 0), 1)} bcm/y raw gas`);
  }
  log(`Petrinex: ${plan.outside.batteries} batteries more than 10 km from any GEM field are left out – ${kbd(plan.outside.oil)} kb/d oil and condensate, ${round(plan.outside.gas, 1)} bcm/y gas`);
  log(`Petrinex: ${plan.schemes.length} oil sands schemes without a GEM unit added – ${kbd(plan.schemes.reduce((t, s) => t + s.oil12, 0))} kb/d (${plan.schemes.filter((s) => s.source === 'aer').length} with the AER's volumes at their operator's batteries)`);
  return plan;
}

export function petrinexNote(r) {
  if (!r.batteries) return `Petrinex (Alberta and Saskatchewan's reporting system) has no producing battery in or near this field (monthly volumes to ${r.to}): its production, if any, is reported at batteries in a neighbouring field and counted there. Global Energy Monitor's estimate is not used, so it is not counted twice.`;
  const ops = r.operators.slice(0, 3).map((o) => `${titleCase(o.company)} ${Math.round(o.share * 100)} %`).join(', ');
  return `Production is reported monthly to Petrinex by the ${r.batteries} batteries in this field (within its outline, or within 10 km of it when no other outline is closer – battery positions come from their legal location), to ${r.to} – not an estimate. Oil includes condensate; gas is raw gas as produced. Operators of the batteries: ${ops}. Owners from Global Energy Monitor. Source: Petrinex public data, © Government of Alberta.`;
}

/** The state sources (wellFields in statewells.mjs): who publishes, the name of their field level, the field key. */
export const STATES = {
  'North Dakota': { abbr: 'nd', source: 'North Dakota Department of Mineral Resources (Monthly Production Report)', short: 'the North Dakota Department of Mineral Resources', unit: 'field', basin: () => 'Williston', fieldKey: (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim(), get: () => ndicProduction({ log }) },
  'New Mexico': { abbr: 'nm', source: 'New Mexico Oil Conservation Division (production per well, via GO-TECH, New Mexico Tech)', short: 'the New Mexico Oil Conservation Division', unit: 'pool', basin: ([lon, lat]) => (lat < 34 ? 'Permian' : lon < -106 ? 'San Juan' : lon > -105.5 && lat > 36 ? 'Raton' : null), fieldKey: nmFieldKey, get: () => gotechProduction({ log }) },
};

/**
 * North Dakota and New Mexico: the wells reported to the state in GEM's units, and the rest per field or pool
 * (wellFields) – { reported: Map unit → report, groups: [...with state], plans: { state: plan } }, or null when neither
 * state can be read.
 */
export async function stateProduction(units) {
  const reported = new Map();
  const groups = [];
  const plans = {};
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  for (const [state, S] of Object.entries(STATES)) {
    const own = units.filter((f) => f.properties['StartState/Province'] === state).map((f) => f.properties);
    let plan;
    try {
      plan = wellFields(await S.get(), own, { fieldKey: S.fieldKey });
    } catch (e) {
      log(`WARNING ${state}: production per well not read (${why(e)}) – GEM's estimates kept`);
      continue;
    }
    plans[state] = plan;
    for (const [u, r] of plan.reported) reported.set(u, { ...r, state });
    for (const g of plan.groups) groups.push({ ...g, state });
    const rep = [...plan.reported.values()];
    log(`${state}: ${kbd(plan.total.oil12)} kb/d oil and condensate, ${round(plan.total.gas12, 1)} bcm/y gas reported (to ${plan.to}) – ${rep.filter((r) => !r.idle).length} of ${own.length} GEM units matched (${kbd(rep.reduce((t, r) => t + r.oil12, 0))} kb/d), ${rep.filter((r) => r.idle).length} whose operator reports nothing there set to zero, ${plan.unmatched.length} keep GEM's estimate${plan.unmatched.length ? ` (${plan.unmatched.slice(0, 4).map((u) => u.PipelineName).join(', ')})` : ''}`);
    log(`${state}: ${plan.groups.length} ${S.unit}s added for the wells no GEM unit takes – ${kbd(plan.groups.reduce((t, g) => t + g.oil12, 0))} kb/d; ${plan.left.groups} smaller ones left out – ${kbd(plan.left.oil12)} kb/d, ${round(plan.left.gas12, 2)} bcm/y`);
  }
  return Object.keys(plans).length ? { reported, groups, plans } : null;
}

export function stateNote(r) {
  const S = STATES[r.state];
  if (r.idle) return `${S.short[0].toUpperCase()}${S.short.slice(1)} reports no production by this operator in this ${S.unit === 'pool' ? 'formation' : 'field'} (monthly production per well, to ${r.to}): the wells there are reported by other operators today and counted at their units, or at the ${S.unit}s shown for operators Global Energy Monitor has no unit for. Global Energy Monitor's estimate is not used, so it is not counted twice.`;
  const first = r.monthly.find((x) => x.oe > 0);
  const ops = r.operators.slice(0, 3).map((o) => `${rrcOperatorName(o.company)} ${Math.round(o.share * 100)} %`).join(', ');
  return `Production is reported monthly per well to ${S.short} (${r.wells} producing wells of ${ops}${first ? `, from ${first.y}` : ''} to ${r.to}) – not an estimate. Oil includes condensate; gas is gas as produced. Owners from Global Energy Monitor.`;
}
