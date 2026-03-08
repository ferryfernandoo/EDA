import React, { createContext, useContext, useEffect, useState } from 'react'
import { Material } from '../types'

const MATERIALS_KEY = 'dn_materials_v1'

// helper list of numeric keys used throughout the app
const numericKeys: Array<keyof Material> = ['bandGapEV','resistivityOhmM','conductivitySPerM','electronMobilityCm2Vsec','holeMobilityCm2Vsec','saturationVelocityMS','thermalConductivityWmK','specificHeatJkgK','densityKgM3','meltingPointK','maxOperatingTempK','refractiveIndex','dielectricConstant','youngsModulusGPa','poissonRatio','etchRateNmPerMin','costIndex']

const seedMaterials: Material[] = [
  {
    id: 'si',
    name: 'Silicon (Si)',
    formula: 'Si',
    bandGapEV: 1.12,
    resistivityOhmM: 2.3e3,
    conductivitySPerM: 1 / 2.3e3,
    electronMobilityCm2Vsec: 1500,
    holeMobilityCm2Vsec: 450,
    saturationVelocityMS: 1e5,
    thermalConductivityWmK: 149,
    specificHeatJkgK: 700,
    densityKgM3: 2330,
    meltingPointK: 1687,
    maxOperatingTempK: 873,
    refractiveIndex: 3.48,
    dielectricConstant: 11.7,
    youngsModulusGPa: 130,
    poissonRatio: 0.28,
    etchRateNmPerMin: 0,
    depositionMethods: ['CVD','Epitaxy'],
    costIndex: 50,
    tags: ['semiconductor','substrate'],
    comments: 'Common semiconductor substrate; wide usage in IC manufacturing.',
    properties: {},
    components: []
  },

  {
    id: 'al',
    name: 'Aluminium (Al)',
    formula: 'Al',
    bandGapEV: 0,
    resistivityOhmM: 2.65e-8,
    conductivitySPerM: 1 / 2.65e-8,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 2.0e6,
    thermalConductivityWmK: 237,
    specificHeatJkgK: 897,
    densityKgM3: 2700,
    meltingPointK: 933.5,
    maxOperatingTempK: 873,
    refractiveIndex: 1.39,
    dielectricConstant: 1,
    youngsModulusGPa: 70,
    poissonRatio: 0.33,
    etchRateNmPerMin: 0,
    depositionMethods: ['PVD','Evaporation','Sputter'],
    costIndex: 30,
    tags: ['metal','interconnect'],
    comments: 'Common interconnect metal; good conductivity, low cost.',
    properties: {},
    components: []
  },

  {
    id: 'cu',
    name: 'Copper (Cu)',
    formula: 'Cu',
    bandGapEV: 0,
    resistivityOhmM: 1.68e-8,
    conductivitySPerM: 1 / 1.68e-8,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 2.2e6,
    thermalConductivityWmK: 401,
    specificHeatJkgK: 385,
    densityKgM3: 8960,
    meltingPointK: 1358,
    maxOperatingTempK: 873,
    refractiveIndex: 1.4,
    dielectricConstant: 1,
    youngsModulusGPa: 110,
    poissonRatio: 0.34,
    etchRateNmPerMin: 0,
    depositionMethods: ['Electroplating','PVD'],
    costIndex: 40,
    tags: ['metal','interconnect'],
    comments: 'High conductivity metal used for advanced interconnects.',
    properties: {},
    components: []
  },

  {
    id: 'sio2',
    name: 'Silicon Dioxide (SiO2)',
    formula: 'SiO2',
    bandGapEV: 9.0,
    resistivityOhmM: 1e12,
    conductivitySPerM: 1e-12,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 1.4,
    specificHeatJkgK: 703,
    densityKgM3: 2200,
    meltingPointK: 1986,
    maxOperatingTempK: 873,
    refractiveIndex: 1.46,
    dielectricConstant: 3.9,
    youngsModulusGPa: 73,
    poissonRatio: 0.17,
    etchRateNmPerMin: 0,
    depositionMethods: ['CVD','Thermal oxidation'],
    costIndex: 20,
    tags: ['dielectric','insulator'],
    comments: 'Gate/insulator oxide; low-k relative to other dielectrics.',
    properties: {},
    components: []
  },

  {
    id: 'ag',
    name: 'Silver (Ag)',
    formula: 'Ag',
    bandGapEV: 0,
    resistivityOhmM: 1.59e-8,
    conductivitySPerM: 1 / 1.59e-8,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 2.0e6,
    thermalConductivityWmK: 429,
    specificHeatJkgK: 235,
    densityKgM3: 10490,
    meltingPointK: 1234,
    maxOperatingTempK: 873,
    refractiveIndex: 0.2,
    dielectricConstant: 1,
    youngsModulusGPa: 83,
    poissonRatio: 0.37,
    etchRateNmPerMin: 0,
    depositionMethods: ['Electroplating','PVD'],
    costIndex: 150,
    tags: ['metal','plating'],
    comments: 'High conductivity noble metal used for plating and connectors.',
    properties: {},
    components: []
  },

  {
    id: 'fr4',
    name: 'FR4 (epoxy fiberglass)',
    formula: 'epoxy-fiberglass',
    bandGapEV: 0,
    resistivityOhmM: 1e12,
    conductivitySPerM: 1e-12,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 0.30,
    specificHeatJkgK: 1100,
    densityKgM3: 1850,
    meltingPointK: 673,
    maxOperatingTempK: 423,
    refractiveIndex: 1.50,
    dielectricConstant: 4.5,
    youngsModulusGPa: 20,
    poissonRatio: 0.20,
    etchRateNmPerMin: 0,
    depositionMethods: ['Lamination'],
    costIndex: 10,
    tags: ['pcb','substrate'],
    comments: 'Standard PCB laminate (glass‑epoxy).',
    properties: {},
    components: []
  },

  {
    id: 'rogers4350b',
    name: 'Rogers 4350B',
    formula: 'ro4350b',
    bandGapEV: 0,
    resistivityOhmM: 1e12,
    conductivitySPerM: 1e-12,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 0.70,
    specificHeatJkgK: 1000,
    densityKgM3: 1940,
    meltingPointK: 800,
    maxOperatingTempK: 523,
    refractiveIndex: 1.60,
    dielectricConstant: 3.48,
    youngsModulusGPa: 15,
    poissonRatio: 0.20,
    etchRateNmPerMin: 0,
    depositionMethods: ['Lamination'],
    costIndex: 60,
    tags: ['pcb','rf-substrate'],
    comments: 'High‑frequency PCB substrate (low loss).',
    properties: {},
    components: []
  },

  {
    id: 'polyimide',
    name: 'Polyimide (Kapton)',
    formula: '(C22H10N2O5)n',
    bandGapEV: 0,
    resistivityOhmM: 1e13,
    conductivitySPerM: 1e-13,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 0.12,
    specificHeatJkgK: 1090,
    densityKgM3: 1420,
    meltingPointK: 700,
    maxOperatingTempK: 673,
    refractiveIndex: 1.64,
    dielectricConstant: 3.4,
    youngsModulusGPa: 2.5,
    poissonRatio: 0.34,
    etchRateNmPerMin: 0,
    depositionMethods: ['Spin-coating','Film'],
    costIndex: 30,
    tags: ['polymer','flex','substrate'],
    comments: 'Polyimide films used for flexible PCBs and caps.',
    properties: {},
    components: []
  },

  {
    id: 'mold-epoxy',
    name: 'Epoxy mold compound',
    formula: 'epoxy-mold',
    bandGapEV: 0,
    resistivityOhmM: 1e12,
    conductivitySPerM: 1e-12,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 1.5,
    specificHeatJkgK: 1000,
    densityKgM3: 1900,
    meltingPointK: 673,
    maxOperatingTempK: 473,
    refractiveIndex: 1.55,
    dielectricConstant: 3.2,
    youngsModulusGPa: 10,
    poissonRatio: 0.35,
    etchRateNmPerMin: 0,
    depositionMethods: ['Molding','Dispensing'],
    costIndex: 20,
    tags: ['package','encapsulation'],
    comments: 'Common IC package encapsulation (epoxy compound).',
    properties: {},
    components: []
  },

  {
    id: 'al2o3',
    name: 'Alumina (Al2O3)',
    formula: 'Al2O3',
    bandGapEV: 8.8,
    resistivityOhmM: 1e14,
    conductivitySPerM: 1e-14,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 30,
    specificHeatJkgK: 880,
    densityKgM3: 3950,
    meltingPointK: 2345,
    maxOperatingTempK: 1273,
    refractiveIndex: 1.76,
    dielectricConstant: 9.8,
    youngsModulusGPa: 300,
    poissonRatio: 0.22,
    etchRateNmPerMin: 0,
    depositionMethods: ['Sintering','CVD'],
    costIndex: 80,
    tags: ['ceramic','package','substrate'],
    comments: 'Alumina ceramic used for substrates and packages.',
    properties: {},
    components: []
  },

  {
    id: 'hfo2',
    name: 'Hafnium Oxide (HfO2)',
    formula: 'HfO2',
    bandGapEV: 5.3,
    resistivityOhmM: 1e12,
    conductivitySPerM: 1e-12,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 0.5,
    specificHeatJkgK: 250,
    densityKgM3: 9680,
    meltingPointK: 3000,
    maxOperatingTempK: 1273,
    refractiveIndex: 2.1,
    dielectricConstant: 25,
    youngsModulusGPa: 140,
    poissonRatio: 0.25,
    etchRateNmPerMin: 0.5,
    depositionMethods: ['ALD','CVD'],
    costIndex: 120,
    tags: ['high-k','dielectric'],
    comments: 'High‑k gate dielectric used in advanced CMOS.',
    properties: {},
    components: []
  },

  {
    id: 'sn',
    name: 'Tin (Sn)',
    formula: 'Sn',
    bandGapEV: 0,
    resistivityOhmM: 1.09e-7,
    conductivitySPerM: 1 / 1.09e-7,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 2.0e6,
    thermalConductivityWmK: 67,
    specificHeatJkgK: 230,
    densityKgM3: 7310,
    meltingPointK: 505,
    maxOperatingTempK: 523,
    refractiveIndex: 0.3,
    dielectricConstant: 1,
    youngsModulusGPa: 50,
    poissonRatio: 0.34,
    etchRateNmPerMin: 0,
    depositionMethods: ['Soldering','PVD'],
    costIndex: 20,
    tags: ['metal','solder'],
    comments: 'Primary element in common solder alloys.',
    properties: {},
    components: []
  },

  {
    id: 'sac305',
    name: 'SAC305 (Sn96.5Ag3.0Cu0.5)',
    formula: 'Sn96.5Ag3.0Cu0.5',
    bandGapEV: 0,
    resistivityOhmM: 1.25e-7,
    conductivitySPerM: 1 / 1.25e-7,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 2.0e6,
    thermalConductivityWmK: 50,
    specificHeatJkgK: 230,
    densityKgM3: 8200,
    meltingPointK: 493,
    maxOperatingTempK: 523,
    refractiveIndex: 0.3,
    dielectricConstant: 1,
    youngsModulusGPa: 40,
    poissonRatio: 0.35,
    etchRateNmPerMin: 0,
    depositionMethods: ['Soldering','Reflow'],
    costIndex: 15,
    tags: ['solder','alloy'],
    comments: 'Common Pb‑free solder alloy used in PCB assembly.',
    properties: {},
    components: [
      { materialId: 'sn', fractionPercent: 96.5 },
      { materialId: 'ag', fractionPercent: 3.0 },
      { materialId: 'cu', fractionPercent: 0.5 }
    ]
  },

  {
    id: 'au',
    name: 'Gold (Au)',
    formula: 'Au',
    bandGapEV: 0,
    resistivityOhmM: 2.44e-8,
    conductivitySPerM: 1 / 2.44e-8,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 2.0e6,
    thermalConductivityWmK: 318,
    specificHeatJkgK: 129,
    densityKgM3: 19300,
    meltingPointK: 1337,
    maxOperatingTempK: 873,
    refractiveIndex: 0.47,
    dielectricConstant: 1,
    youngsModulusGPa: 79,
    poissonRatio: 0.44,
    etchRateNmPerMin: 0,
    depositionMethods: ['Electroplating','PVD'],
    costIndex: 200,
    tags: ['metal','plating','noble'],
    comments: 'Noble metal for wirebonding/plating and corrosion resistance.',
    properties: {},
    components: []
  },

  {
    id: 'ni',
    name: 'Nickel (Ni)',
    formula: 'Ni',
    bandGapEV: 0,
    resistivityOhmM: 6.99e-8,
    conductivitySPerM: 1 / 6.99e-8,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 2.0e6,
    thermalConductivityWmK: 90,
    specificHeatJkgK: 440,
    densityKgM3: 8908,
    meltingPointK: 1728,
    maxOperatingTempK: 873,
    refractiveIndex: 1.9,
    dielectricConstant: 1,
    youngsModulusGPa: 200,
    poissonRatio: 0.31,
    etchRateNmPerMin: 0,
    depositionMethods: ['Electroplating','PVD'],
    costIndex: 60,
    tags: ['metal','plating'],
    comments: 'Barrier / plating metal common in PCB and packaging.',
    properties: {},
    components: []
  },

  {
    id: 'w',
    name: 'Tungsten (W)',
    formula: 'W',
    bandGapEV: 0,
    resistivityOhmM: 5.6e-8,
    conductivitySPerM: 1 / 5.6e-8,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 2.0e6,
    thermalConductivityWmK: 173,
    specificHeatJkgK: 134,
    densityKgM3: 19250,
    meltingPointK: 3695,
    maxOperatingTempK: 3000,
    refractiveIndex: 2.9,
    dielectricConstant: 1,
    youngsModulusGPa: 400,
    poissonRatio: 0.28,
    etchRateNmPerMin: 0,
    depositionMethods: ['CVD','PVD'],
    costIndex: 100,
    tags: ['metal','barrier','via-fill'],
    comments: 'High‑melting metal used for vias and contacts in specialty processes.',
    properties: {},
    components: []
  },

  {
    id: 'tinit',
    name: 'Titanium Nitride (TiN)',
    formula: 'TiN',
    bandGapEV: 0,
    resistivityOhmM: 2.4e-6,
    conductivitySPerM: 1 / 2.4e-6,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 21,
    specificHeatJkgK: 520,
    densityKgM3: 5220,
    meltingPointK: 2923,
    maxOperatingTempK: 1273,
    refractiveIndex: 2.6,
    dielectricConstant: 10,
    youngsModulusGPa: 250,
    poissonRatio: 0.22,
    etchRateNmPerMin: 5,
    depositionMethods: ['PVD','ALD','CVD'],
    costIndex: 80,
    tags: ['barrier','hardmask'],
    comments: 'Conductive hardmask / diffusion barrier often used in BEOL.',
    properties: {},
    components: []
  },

  {
    id: 'gaas',
    name: 'Gallium Arsenide (GaAs)',
    formula: 'GaAs',
    bandGapEV: 1.424,
    resistivityOhmM: 1e6,
    conductivitySPerM: 1e-6,
    electronMobilityCm2Vsec: 8500,
    holeMobilityCm2Vsec: 400,
    saturationVelocityMS: 2.0e5,
    thermalConductivityWmK: 55,
    specificHeatJkgK: 330,
    densityKgM3: 5320,
    meltingPointK: 1511,
    maxOperatingTempK: 873,
    refractiveIndex: 3.3,
    dielectricConstant: 12.9,
    youngsModulusGPa: 85,
    poissonRatio: 0.31,
    etchRateNmPerMin: 10,
    depositionMethods: ['MBE','MOCVD'],
    costIndex: 200,
    tags: ['semiconductor','compound'],
    comments: 'III‑V semiconductor for RF and optoelectronics.',
    properties: {},
    components: []
  },

  {
    id: 'gan',
    name: 'Gallium Nitride (GaN)',
    formula: 'GaN',
    bandGapEV: 3.4,
    resistivityOhmM: 1e6,
    conductivitySPerM: 1e-6,
    electronMobilityCm2Vsec: 1500,
    holeMobilityCm2Vsec: 100,
    saturationVelocityMS: 2.0e5,
    thermalConductivityWmK: 130,
    specificHeatJkgK: 490,
    densityKgM3: 6150,
    meltingPointK: 3000,
    maxOperatingTempK: 1273,
    refractiveIndex: 2.3,
    dielectricConstant: 9.0,
    youngsModulusGPa: 300,
    poissonRatio: 0.20,
    etchRateNmPerMin: 5,
    depositionMethods: ['MOCVD','MBE'],
    costIndex: 300,
    tags: ['semiconductor','power','wide-bandgap'],
    comments: 'Wide‑bandgap semiconductor for power/high‑frequency devices.',
    properties: {},
    components: []
  },

  {
    id: 'sic',
    name: 'Silicon Carbide (SiC)',
    formula: 'SiC',
    bandGapEV: 2.36,
    resistivityOhmM: 1e6,
    conductivitySPerM: 1e-6,
    electronMobilityCm2Vsec: 800,
    holeMobilityCm2Vsec: 100,
    saturationVelocityMS: 2.0e5,
    thermalConductivityWmK: 370,
    specificHeatJkgK: 750,
    densityKgM3: 3210,
    meltingPointK: 3023,
    maxOperatingTempK: 1273,
    refractiveIndex: 2.6,
    dielectricConstant: 9.7,
    youngsModulusGPa: 450,
    poissonRatio: 0.14,
    etchRateNmPerMin: 2,
    depositionMethods: ['CVD','Sublimation'],
    costIndex: 250,
    tags: ['semiconductor','power','wide-bandgap'],
    comments: 'Wide bandgap material used for high‑temperature / high‑voltage devices.',
    properties: {},
    components: []
  },

  {
    id: 'photoresist',
    name: 'Photoresist (positive)',
    formula: 'photoresist',
    bandGapEV: 0,
    resistivityOhmM: 1e13,
    conductivitySPerM: 1e-13,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 0.12,
    specificHeatJkgK: 1200,
    densityKgM3: 1200,
    meltingPointK: 450,
    maxOperatingTempK: 350,
    refractiveIndex: 1.60,
    dielectricConstant: 3.0,
    youngsModulusGPa: 3,
    poissonRatio: 0.35,
    etchRateNmPerMin: 0.5,
    depositionMethods: ['Spin-coating'],
    costIndex: 15,
    tags: ['photoresist','process'],
    comments: 'Positive photoresist used in lithography processes.',
    properties: {},
    components: []
  },

  {
    id: 'soldermask',
    name: 'Soldermask (epoxy)',
    formula: 'soldermask',
    bandGapEV: 0,
    resistivityOhmM: 1e12,
    conductivitySPerM: 1e-12,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 0.20,
    specificHeatJkgK: 1200,
    densityKgM3: 1200,
    meltingPointK: 600,
    maxOperatingTempK: 523,
    refractiveIndex: 1.55,
    dielectricConstant: 3.5,
    youngsModulusGPa: 2,
    poissonRatio: 0.35,
    etchRateNmPerMin: 0,
    depositionMethods: ['Screen-print','Lamination'],
    costIndex: 5,
    tags: ['pcb','coating'],
    comments: 'Soldermask used to protect PCB traces and prevent bridging.',
    properties: {},
    components: []
  },

  {
    id: 'parylene',
    name: 'Parylene C',
    formula: 'parylene-C',
    bandGapEV: 0,
    resistivityOhmM: 1e14,
    conductivitySPerM: 1e-14,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 0.08,
    specificHeatJkgK: 1000,
    densityKgM3: 1280,
    meltingPointK: 673,
    maxOperatingTempK: 423,
    refractiveIndex: 1.66,
    dielectricConstant: 3.15,
    youngsModulusGPa: 3,
    poissonRatio: 0.40,
    etchRateNmPerMin: 0,
    depositionMethods: ['CVD'],
    costIndex: 40,
    tags: ['coating','conformal'],
    comments: 'Conformal coating applied by CVD for moisture protection.',
    properties: {},
    components: []
  },

  {
    id: 'pet',
    name: 'PET (Polyethylene terephthalate)',
    formula: 'C10H8O4',
    bandGapEV: 0,
    resistivityOhmM: 1e13,
    conductivitySPerM: 1e-13,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 0.15,
    specificHeatJkgK: 1200,
    densityKgM3: 1380,
    meltingPointK: 523,
    maxOperatingTempK: 373,
    refractiveIndex: 1.57,
    dielectricConstant: 3.2,
    youngsModulusGPa: 2.8,
    poissonRatio: 0.38,
    etchRateNmPerMin: 0,
    depositionMethods: ['Extrusion','Film'],
    costIndex: 8,
    tags: ['polymer','substrate'],
    comments: 'Common polymer film used in flexible substrates and insulation.',
    properties: {},
    components: []
  },

  {
    id: 'thermal-grease',
    name: 'Thermal grease (generic)',
    formula: 'tim-paste',
    bandGapEV: 0,
    resistivityOhmM: 1e9,
    conductivitySPerM: 1e-9,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 4,
    specificHeatJkgK: 1000,
    densityKgM3: 2600,
    meltingPointK: 400,
    maxOperatingTempK: 423,
    refractiveIndex: 1.40,
    dielectricConstant: 3,
    youngsModulusGPa: 0.01,
    poissonRatio: 0.49,
    etchRateNmPerMin: 0,
    depositionMethods: ['Paste','Dispense'],
    costIndex: 25,
    tags: ['thermal-interface','tim'],
    comments: 'Thermal interface material (grease/paste) for heat transfer.',
    properties: {},
    components: []
  },

  {
    id: 'underfill',
    name: 'Underfill epoxy',
    formula: 'underfill-epoxy',
    bandGapEV: 0,
    resistivityOhmM: 1e12,
    conductivitySPerM: 1e-12,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 1.0,
    specificHeatJkgK: 900,
    densityKgM3: 1800,
    meltingPointK: 650,
    maxOperatingTempK: 473,
    refractiveIndex: 1.55,
    dielectricConstant: 3.1,
    youngsModulusGPa: 5,
    poissonRatio: 0.35,
    etchRateNmPerMin: 0,
    depositionMethods: ['Dispensing','Curing'],
    costIndex: 30,
    tags: ['adhesive','package'],
    comments: 'Encapsulant/underfill for flip‑chip / BGA packages.',
    properties: {},
    components: []
  },

  // additional elements/dopants
  {
    id: 'b',
    name: 'Boron (B)',
    formula: 'B',
    bandGapEV: 0,
    resistivityOhmM: 1e-5,
    conductivitySPerM: 1 / 1e-5,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 27,
    specificHeatJkgK: 1800,
    densityKgM3: 2500,
    meltingPointK: 2348,
    maxOperatingTempK: 873,
    refractiveIndex: 2.1,
    dielectricConstant: 1,
    youngsModulusGPa: 450,
    poissonRatio: 0.20,
    etchRateNmPerMin: 0,
    depositionMethods: ['CVD'],
    costIndex: 100,
    tags: ['element','dopant'],
    comments: 'Elemental boron used as p‑type dopant in silicon.',
    properties: {},
    components: []
  },
  {
    id: 'p',
    name: 'Phosphorus (P)',
    formula: 'P',
    bandGapEV: 0,
    resistivityOhmM: 1e-5,
    conductivitySPerM: 1 / 1e-5,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 0.237,
    specificHeatJkgK: 710,
    densityKgM3: 1820,
    meltingPointK: 317,
    maxOperatingTempK: 873,
    refractiveIndex: 1.5,
    dielectricConstant: 1,
    youngsModulusGPa: 100,
    poissonRatio: 0.34,
    etchRateNmPerMin: 0,
    depositionMethods: ['Diffusion'],
    costIndex: 80,
    tags: ['element','dopant'],
    comments: 'n‑type dopant for silicon; also used in phosphosilicate glass.',
    properties: {},
    components: []
  },
  {
    id: 'as-element',
    name: 'Arsenic (As)',
    formula: 'As',
    bandGapEV: 0,
    resistivityOhmM: 3.5e-7,
    conductivitySPerM: 1 / 3.5e-7,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 50,
    specificHeatJkgK: 330,
    densityKgM3: 5600,
    meltingPointK: 1090,
    maxOperatingTempK: 873,
    refractiveIndex: 3.0,
    dielectricConstant: 10,
    youngsModulusGPa: 65,
    poissonRatio: 0.30,
    etchRateNmPerMin: 0,
    depositionMethods: ['MBE','CVD'],
    costIndex: 120,
    tags: ['element','dopant'],
    comments: 'n‑type dopant used in silicon and compound semiconductors.',
    properties: {},
    components: []
  },
  {
    id: 'c',
    name: 'Carbon (C)',
    formula: 'C',
    bandGapEV: 5.5,                // use diamond‑like band gap for semiconducting mixture
    resistivityOhmM: 5e-5,         // graphite order of magnitude
    conductivitySPerM: 1 / 5e-5,
    electronMobilityCm2Vsec: 1000, // typical graphite/diamond
    holeMobilityCm2Vsec: 750,
    saturationVelocityMS: 1e5,
    thermalConductivityWmK: 2000, // diamond high conductivity
    specificHeatJkgK: 710,
    densityKgM3: 2260,
    meltingPointK: 3823,
    maxOperatingTempK: 273,
    refractiveIndex: 2.4,
    dielectricConstant: 5,
    youngsModulusGPa: 1000,
    poissonRatio: 0.20,
    etchRateNmPerMin: 0,
    depositionMethods: ['CVD'],
    costIndex: 40,
    tags: ['element','conductive'],
    comments: 'Graphite / carbon used in composite materials and electrodes.',
    properties: {},
    components: []
  },
  {
    id: 'n',
    name: 'Nitrogen (N2)',
    formula: 'N2',
    bandGapEV: 0,
    resistivityOhmM: 1e14,
    conductivitySPerM: 1e-14,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 0.025,
    specificHeatJkgK: 1040,
    densityKgM3: 1.25,
    meltingPointK: 63,
    maxOperatingTempK: 300,
    refractiveIndex: 1.0003,
    dielectricConstant: 1,
    youngsModulusGPa: 0,
    poissonRatio: 0,
    etchRateNmPerMin: 0,
    depositionMethods: ['Gas'],
    costIndex: 5,
    tags: ['gas','process'],
    comments: 'Inert gas used for atmospheres and doping processes.',
    properties: {},
    components: []
  },
  {
    id: 'o2',
    name: 'Oxygen (O2)',
    formula: 'O2',
    bandGapEV: 0,
    resistivityOhmM: 1e16,
    conductivitySPerM: 1e-16,
    electronMobilityCm2Vsec: 0,
    holeMobilityCm2Vsec: 0,
    saturationVelocityMS: 0,
    thermalConductivityWmK: 0.026,
    specificHeatJkgK: 918,
    densityKgM3: 1.43,
    meltingPointK: 54,
    maxOperatingTempK: 300,
    refractiveIndex: 1.0003,
    dielectricConstant: 1,
    youngsModulusGPa: 0,
    poissonRatio: 0,
    etchRateNmPerMin: 0,
    depositionMethods: ['Gas'],
    costIndex: 5,
    tags: ['gas','process'],
    comments: 'Reactive gas used for oxidation and growth processes.',
    properties: {},
    components: []
  }
]

// emit console warnings for any zero-valued numeric field so user can "perlengkap" data
seedMaterials.forEach(m => {
  numericKeys.forEach(k => {
    const v = (m as any)[k]
    if (typeof v === 'number' && v === 0) {
      console.warn(`Material "${m.name}" has ${k} === 0; please provide a proper value`)
    }
  })
})

type MaterialsContextType = {
  materials: Material[]
  addMaterial: (m: Material) => void
  updateMaterial: (id: string, patch: Partial<Material>) => void
  deleteMaterial: (id: string) => void
  getById: (id: string) => Material | undefined
  search: (q: string) => Material[]
  importJSON: (text: string) => void
  exportJSON: () => string
}

const MaterialsContext = createContext<MaterialsContextType | undefined>(undefined)

export function MaterialsProvider({ children }: { children: React.ReactNode }) {
  const [materials, setMaterials] = useState<Material[]>([])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(MATERIALS_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Material[]
        // merge any missing seed materials (preserve user's materials)
        const existingIds = new Set(parsed.map(m => m.id))
        const missing = seedMaterials.filter(s => !existingIds.has(s.id))
        if (missing.length > 0) {
          const merged = [...parsed, ...missing]
          console.info(`Materials: merged ${missing.length} missing seed materials`)
          setMaterials(merged)
          localStorage.setItem(MATERIALS_KEY, JSON.stringify(merged))
          return
        }
        setMaterials(parsed)
        return
      }
    } catch (err) {
      // ignore
    }

    // seed (first run)
    setMaterials(seedMaterials)
    localStorage.setItem(MATERIALS_KEY, JSON.stringify(seedMaterials))
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(MATERIALS_KEY, JSON.stringify(materials))
    } catch (err) {
      console.error('Failed to persist materials', err)
    }
  }, [materials])

  // runtime validator used when importing/updating materials ("All fields" policy)
  const validateMaterial = (m: Material) => {
    if (!m || typeof m !== 'object') throw new Error('Invalid material')
    if (typeof m.id !== 'string' || !m.id.trim()) throw new Error('Material.id is required')
    if (typeof m.name !== 'string' || !m.name.trim()) throw new Error('Material.name is required')

    const numberFields = [
      'bandGapEV','resistivityOhmM','conductivitySPerM','electronMobilityCm2Vsec','holeMobilityCm2Vsec','saturationVelocityMS',
      'thermalConductivityWmK','specificHeatJkgK','densityKgM3','meltingPointK','maxOperatingTempK','refractiveIndex','dielectricConstant',
      'youngsModulusGPa','poissonRatio','etchRateNmPerMin','costIndex'
    ] as (keyof Material)[]

    for (const k of numberFields) {
      const v = (m as any)[k]
      if (typeof v !== 'number' || Number.isNaN(v)) throw new Error(`${String(k)} must be a number`)
    }

    if (!Array.isArray((m as any).depositionMethods)) throw new Error('depositionMethods must be an array')
    if (!Array.isArray(m.tags)) throw new Error('tags must be an array')
    if (typeof (m as any).properties !== 'object') throw new Error('properties must be an object')
    if (!Array.isArray(m.components)) throw new Error('components must be an array')

    if (m.components && m.components.length) {
      let sum = 0
      for (const c of m.components) {
        if (!c.materialId || typeof c.materialId !== 'string') throw new Error('component.materialId is required')
        if (typeof c.fractionPercent !== 'number' || Number.isNaN(c.fractionPercent)) throw new Error('component.fractionPercent must be a number')
        sum += c.fractionPercent
      }
      if (Math.abs(sum - 100) > 0.1) throw new Error('component fractions must sum to 100')
    }

    return true
  }

  const addMaterial = (m: Material) => {
    setMaterials((prev) => {
      const next = [...prev, m]
      return next
    })
  }

  const updateMaterial = (id: string, patch: Partial<Material>) => {
    setMaterials((prev) => {
      const next = prev.map(m => (m.id === id ? { ...m, ...patch } : m))
      const updated = next.find(x => x.id === id)
      if (updated) {
        try {
          validateMaterial(updated)
        } catch (err) {
          // rethrow so callers (UI) can show error
          throw err
        }
      }
      return next
    })
  }

  const deleteMaterial = (id: string) => {
    setMaterials((prev) => prev.filter(m => m.id !== id))
  }

  const getById = (id: string) => materials.find(m => m.id === id)

  const search = (q: string) => {
    const s = q.trim().toLowerCase()
    if (!s) return materials
    return materials.filter(m => {
      if (m.name.toLowerCase().includes(s)) return true
      if ((m.tags || []).some(t => t.toLowerCase().includes(s))) return true
      if ((m.comments || '').toLowerCase().includes(s)) return true
      // search numeric fields as text
      for (const k of ['bandGapEV','resistivityOhmM','thermalConductivityWmK'] as any) {
        const v = (m as any)[k]
        if (v !== undefined && String(v).toLowerCase().includes(s)) return true
      }
      return false
    })
  }

  const sanitize = (s: string) => s.replace(/</g, '&lt;').replace(/>/g, '&gt;')

  const sanitizeMaterial = (m: Material): Material => {
    const out: any = { ...m }
    // sanitize string fields that show up in UI
    out.id = sanitize(out.id || '')
    out.name = sanitize(out.name || '')
    out.formula = sanitize(out.formula || '')
    out.comments = sanitize(out.comments || '')
    if (Array.isArray(out.tags)) out.tags = out.tags.map((t:string)=>sanitize(t))
    if (Array.isArray(out.depositionMethods)) out.depositionMethods = out.depositionMethods.map((t:string)=>sanitize(t))
    // make sure properties values are also strings sanitized
    if (out.properties && typeof out.properties === 'object') {
      const p: any = {}
      for (const k in out.properties) {
        const val = out.properties[k]
        p[k] = typeof val === 'string' ? sanitize(val) : val
      }
      out.properties = p
    }
    return out
  }

  const importJSON = (text: string) => {
    try {
      const parsed = JSON.parse(text) as Material[]
      if (!Array.isArray(parsed)) throw new Error('Invalid materials JSON')
      // sanitize before validating
      const cleaned = parsed.map(sanitizeMaterial)
      cleaned.forEach(validateMaterial)
      // merge with existing materials (override duplicates by id)
      setMaterials((prev) => {
        const map = new Map(prev.map(m => [m.id, m]))
        for (const m of cleaned) {
          map.set(m.id, m)
        }
        return Array.from(map.values())
      })
    } catch (err) {
      throw err
    }
  }

  const exportJSON = () => JSON.stringify(materials, null, 2)

  return (
    <MaterialsContext.Provider value={{ materials, addMaterial, updateMaterial, deleteMaterial, getById, search, importJSON, exportJSON }}>
      {children}
    </MaterialsContext.Provider>
  )
}

export function useMaterials() {
  const ctx = useContext(MaterialsContext)
  if (!ctx) throw new Error('useMaterials must be used within MaterialsProvider')
  return ctx
}
