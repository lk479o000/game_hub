/**
 * 自动生成，勿手改。源：spec/vfx-contract.json（node scripts/build-contract.mjs）
 * 浏览器 <script> 挂到 window.CBH_VFX_CONTRACT，抖音/Node 走 module.exports。
 */
(function (root, factory) {
  'use strict';
  var contract = factory();
  if (typeof module === 'object' && module.exports) module.exports = contract;
  root.CBH_VFX_CONTRACT = contract;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  return {
    "version": 1,
    "meta": {
      "game": "长坂护幼",
      "engine": "Canvas 2D（浏览器 / 抖音小游戏）",
      "source": "汉字交互特效多 Agent 开发手册 · 第 5 节特效契约",
      "canonical": "spec/vfx-contract.json",
      "mirror": "spec/vfx-contract.js",
      "generatedBy": "scripts/build-contract.mjs",
      "note": "Canvas 没有 Label/TextMeshPro 与顶点着色器；label 节点即字块，glyph 即汉字字形。"
    },
    "style": {
      "palette": {
        "ink": "#241C17",
        "red": "#C0392B",
        "redDeep": "#A3342A",
        "paper": "#F2E6CD",
        "gold": "#C6973F"
      },
      "note": "黑白水墨 + 朱红点缀；汉字即单位，不出现小人"
    },
    "defaults": {
      "maxSameTypeOnScreen": 20,
      "useObjectPool": true,
      "batchRequired": true,
      "channels": [
        "scale",
        "scaleX",
        "scaleY",
        "glyphScaleX",
        "glyphScaleY",
        "color",
        "stroke",
        "dx",
        "dy",
        "advance",
        "rot",
        "alpha"
      ],
      "timelineNote": "每条 t/duration 为区间起点与长度；t 时刻取上一段终点值，保证 0.08/0.18 采样可判定"
    },
    "enemyUnits": {
      "spear": "qiang",
      "archer": "gong",
      "shield": "dun",
      "charge": "qi",
      "boss": "du"
    },
    "bindings": {
      "note": "逻辑层只按此表把事件翻译成 trigger，不在代码里硬编码单位/时长",
      "events": {
        "companionShot": {
          "unitField": "kind",
          "state": "attack",
          "keyPrefix": "c",
          "idField": "cid"
        },
        "slash": {
          "unit": "yun",
          "state": "attack",
          "key": "player"
        },
        "damage": {
          "unitMap": "enemyUnits",
          "mapField": "enemyType",
          "state": "hit",
          "keyPrefix": "e",
          "idField": "eid"
        },
        "enemyDeath": {
          "unitMap": "enemyUnits",
          "mapField": "enemyType",
          "state": "death",
          "keyPrefix": "e",
          "idField": "eid"
        },
        "arrow": {
          "unitMap": "enemyUnits",
          "mapField": "enemyType",
          "state": "attack",
          "keyPrefix": "e",
          "idField": "eid"
        },
        "playerHurt": {
          "unit": "yun",
          "state": "hit",
          "key": "player"
        },
        "adouHurt": {
          "unit": "dou",
          "state": "hit",
          "key": "adou"
        },
        "traySelected": {
          "unitField": "kind",
          "state": "selected",
          "keyPrefix": "t",
          "idField": "slot"
        }
      }
    },
    "units": {
      "gong": {
        "key": "gong",
        "glyph": "弓",
        "name": "弓兵",
        "role": "companion",
        "states": {
          "idle": {
            "unit": "弓",
            "unitKey": "gong",
            "trigger": "idle",
            "totalDuration": 2.4,
            "loop": true,
            "countsAsEffect": false,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 1.2,
                    "scale": 1.02
                  },
                  {
                    "t": 1.2,
                    "duration": 1.2,
                    "scale": 1
                  }
                ]
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": false,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "selected": {
            "unit": "弓",
            "unitKey": "gong",
            "trigger": "selected",
            "totalDuration": 0.28,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.12,
                    "scale": 1.1,
                    "color": "#C6973F",
                    "stroke": 3,
                    "advance": -4
                  },
                  {
                    "t": 0.12,
                    "duration": 0.16,
                    "scale": 1.04,
                    "color": "#C6973F",
                    "stroke": 2,
                    "advance": -2
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "select-ring",
                "params": {
                  "axis": "xy",
                  "amount": 0.04,
                  "from": 0,
                  "duration": 0.12,
                  "releaseAt": 0.12,
                  "releaseDuration": 0.16,
                  "ease": "outQuad",
                  "composite": "min"
                }
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "attack": {
            "unit": "弓",
            "unitKey": "gong",
            "trigger": "attack",
            "totalDuration": 0.25,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.08,
                    "scale": 1.15,
                    "color": "#C0392B",
                    "stroke": 2
                  },
                  {
                    "t": 0.08,
                    "duration": 0.1,
                    "glyphScaleX": 0.7,
                    "glyphScaleY": 1.02,
                    "advance": 0,
                    "color": "#A3342A"
                  },
                  {
                    "t": 0.18,
                    "duration": 0.07,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0,
                    "advance": 0
                  },
                  {
                    "t": 0.25,
                    "duration": 0,
                    "scaleX": 1,
                    "scaleY": 1,
                    "glyphScaleX": 1,
                    "glyphScaleY": 1
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "bow-draw",
                "params": {
                  "axis": "x",
                  "amount": 0.3,
                  "from": 0.08,
                  "duration": 0.1,
                  "releaseAt": 0.18,
                  "releaseDuration": 0.07,
                  "ease": "inOutQuad",
                  "composite": "min"
                }
              },
              {
                "type": "particle",
                "target": "arrow",
                "emitAt": 0.18,
                "count": 1,
                "life": 0.2,
                "direction": "right",
                "speed": 520,
                "particleType": "arrow",
                "color": "#241C17",
                "size": 7
              },
              {
                "type": "hit-feedback",
                "target": "enemy-label",
                "emitAt": 0.18,
                "offset": 3,
                "duration": 0.1,
                "particleCount": 6,
                "particleType": "ink",
                "particleLife": 0.12,
                "screenShake": 3,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "hit": {
            "unit": "弓",
            "unitKey": "gong",
            "trigger": "hit",
            "totalDuration": 0.18,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.06,
                    "scale": 0.94,
                    "color": "#C0392B",
                    "stroke": 2
                  },
                  {
                    "t": 0.06,
                    "duration": 0.12,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "hit-feedback",
                "target": "self",
                "emitAt": 0,
                "offset": 3,
                "duration": 0.1,
                "particleCount": 6,
                "particleType": "ink",
                "particleLife": 0.12,
                "screenShake": 3,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "death": {
            "unit": "弓",
            "unitKey": "gong",
            "trigger": "death",
            "totalDuration": 0.4,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.1,
                    "scale": 1.08,
                    "rot": 0.06,
                    "color": "#7D2119",
                    "stroke": 2
                  },
                  {
                    "t": 0.1,
                    "duration": 0.30000000000000004,
                    "scale": 0.82,
                    "rot": 0.35,
                    "alpha": 0.12,
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "particle",
                "target": "body",
                "emitAt": 0.02,
                "count": 10,
                "life": 0.4,
                "direction": "radial",
                "speed": 150,
                "particleType": "ink",
                "color": "#4A3A2D",
                "size": 5
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          }
        }
      },
      "qiang": {
        "key": "qiang",
        "glyph": "枪",
        "name": "枪兵",
        "role": "companion",
        "states": {
          "idle": {
            "unit": "枪",
            "unitKey": "qiang",
            "trigger": "idle",
            "totalDuration": 2.4,
            "loop": true,
            "countsAsEffect": false,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 1.2,
                    "scale": 1.02
                  },
                  {
                    "t": 1.2,
                    "duration": 1.2,
                    "scale": 1
                  }
                ]
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": false,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "selected": {
            "unit": "枪",
            "unitKey": "qiang",
            "trigger": "selected",
            "totalDuration": 0.28,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.12,
                    "scale": 1.1,
                    "color": "#C6973F",
                    "stroke": 3,
                    "advance": -4
                  },
                  {
                    "t": 0.12,
                    "duration": 0.16,
                    "scale": 1.04,
                    "color": "#C6973F",
                    "stroke": 2,
                    "advance": -2
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "select-ring",
                "params": {
                  "axis": "xy",
                  "amount": 0.04,
                  "from": 0,
                  "duration": 0.12,
                  "releaseAt": 0.12,
                  "releaseDuration": 0.16,
                  "ease": "outQuad",
                  "composite": "min"
                }
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "attack": {
            "unit": "枪",
            "unitKey": "qiang",
            "trigger": "attack",
            "totalDuration": 0.28,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.06,
                    "scale": 1.12,
                    "color": "#C0392B",
                    "stroke": 2
                  },
                  {
                    "t": 0.06,
                    "duration": 0.1,
                    "glyphScaleX": 0.8,
                    "glyphScaleY": 1.02,
                    "advance": 10,
                    "color": "#A3342A"
                  },
                  {
                    "t": 0.16,
                    "duration": 0.12,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0,
                    "advance": 0
                  },
                  {
                    "t": 0.28,
                    "duration": 0,
                    "scaleX": 1,
                    "scaleY": 1,
                    "glyphScaleX": 1,
                    "glyphScaleY": 1
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "spear-thrust",
                "params": {
                  "axis": "x",
                  "amount": 0.2,
                  "from": 0.06,
                  "duration": 0.1,
                  "releaseAt": 0.16,
                  "releaseDuration": 0.12,
                  "ease": "inOutQuad",
                  "composite": "min"
                }
              },
              {
                "type": "particle",
                "target": "muzzle",
                "emitAt": 0.14,
                "count": 3,
                "life": 0.18,
                "direction": "forward",
                "speed": 180,
                "particleType": "dust",
                "color": "#241C17",
                "size": 4
              },
              {
                "type": "hit-feedback",
                "target": "enemy-label",
                "emitAt": 0.14,
                "offset": 3,
                "duration": 0.1,
                "particleCount": 5,
                "particleType": "ink",
                "particleLife": 0.12,
                "screenShake": 3,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "hit": {
            "unit": "枪",
            "unitKey": "qiang",
            "trigger": "hit",
            "totalDuration": 0.18,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.06,
                    "scale": 0.94,
                    "color": "#C0392B",
                    "stroke": 2
                  },
                  {
                    "t": 0.06,
                    "duration": 0.12,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "hit-feedback",
                "target": "self",
                "emitAt": 0,
                "offset": 3,
                "duration": 0.1,
                "particleCount": 5,
                "particleType": "ink",
                "particleLife": 0.12,
                "screenShake": 3,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "death": {
            "unit": "枪",
            "unitKey": "qiang",
            "trigger": "death",
            "totalDuration": 0.38,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.1,
                    "scale": 1.08,
                    "rot": 0.06,
                    "color": "#7D2119",
                    "stroke": 2
                  },
                  {
                    "t": 0.1,
                    "duration": 0.28,
                    "scale": 0.84,
                    "rot": 0.3,
                    "alpha": 0.12,
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "particle",
                "target": "body",
                "emitAt": 0.02,
                "count": 9,
                "life": 0.4,
                "direction": "radial",
                "speed": 150,
                "particleType": "ink",
                "color": "#4A3A2D",
                "size": 5
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          }
        }
      },
      "dao": {
        "key": "dao",
        "glyph": "刀",
        "name": "刀兵",
        "role": "companion",
        "states": {
          "idle": {
            "unit": "刀",
            "unitKey": "dao",
            "trigger": "idle",
            "totalDuration": 2.4,
            "loop": true,
            "countsAsEffect": false,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 1.2,
                    "scale": 1.02
                  },
                  {
                    "t": 1.2,
                    "duration": 1.2,
                    "scale": 1
                  }
                ]
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": false,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "selected": {
            "unit": "刀",
            "unitKey": "dao",
            "trigger": "selected",
            "totalDuration": 0.28,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.12,
                    "scale": 1.1,
                    "color": "#C6973F",
                    "stroke": 3,
                    "advance": -4
                  },
                  {
                    "t": 0.12,
                    "duration": 0.16,
                    "scale": 1.04,
                    "color": "#C6973F",
                    "stroke": 2,
                    "advance": -2
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "select-ring",
                "params": {
                  "axis": "xy",
                  "amount": 0.04,
                  "from": 0,
                  "duration": 0.12,
                  "releaseAt": 0.12,
                  "releaseDuration": 0.16,
                  "ease": "outQuad",
                  "composite": "min"
                }
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "attack": {
            "unit": "刀",
            "unitKey": "dao",
            "trigger": "attack",
            "totalDuration": 0.3,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.06,
                    "scale": 1.2,
                    "color": "#C0392B",
                    "stroke": 3
                  },
                  {
                    "t": 0.06,
                    "duration": 0.08,
                    "glyphScaleX": 0.86,
                    "glyphScaleY": 1.02,
                    "advance": 6,
                    "color": "#A3342A"
                  },
                  {
                    "t": 0.14,
                    "duration": 0.16,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0,
                    "advance": 0
                  },
                  {
                    "t": 0.3,
                    "duration": 0,
                    "scaleX": 1,
                    "scaleY": 1,
                    "glyphScaleX": 1,
                    "glyphScaleY": 1
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "blade-cleave",
                "params": {
                  "axis": "x",
                  "amount": 0.14,
                  "from": 0.06,
                  "duration": 0.08,
                  "releaseAt": 0.14,
                  "releaseDuration": 0.16,
                  "ease": "inOutQuad",
                  "composite": "min"
                }
              },
              {
                "type": "particle",
                "target": "muzzle",
                "emitAt": 0.16,
                "count": 5,
                "life": 0.22,
                "direction": "forward",
                "speed": 220,
                "particleType": "dust",
                "color": "#241C17",
                "size": 5
              },
              {
                "type": "hit-feedback",
                "target": "enemy-label",
                "emitAt": 0.16,
                "offset": 4,
                "duration": 0.12,
                "particleCount": 6,
                "particleType": "ink",
                "particleLife": 0.14,
                "screenShake": 4,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "hit": {
            "unit": "刀",
            "unitKey": "dao",
            "trigger": "hit",
            "totalDuration": 0.18,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.06,
                    "scale": 0.94,
                    "color": "#C0392B",
                    "stroke": 2
                  },
                  {
                    "t": 0.06,
                    "duration": 0.12,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "hit-feedback",
                "target": "self",
                "emitAt": 0,
                "offset": 4,
                "duration": 0.12,
                "particleCount": 6,
                "particleType": "ink",
                "particleLife": 0.14,
                "screenShake": 4,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "death": {
            "unit": "刀",
            "unitKey": "dao",
            "trigger": "death",
            "totalDuration": 0.42,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.1,
                    "scale": 1.08,
                    "rot": 0.06,
                    "color": "#7D2119",
                    "stroke": 2
                  },
                  {
                    "t": 0.1,
                    "duration": 0.31999999999999995,
                    "scale": 0.8,
                    "rot": 0.42,
                    "alpha": 0.12,
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "particle",
                "target": "body",
                "emitAt": 0.02,
                "count": 11,
                "life": 0.4,
                "direction": "radial",
                "speed": 150,
                "particleType": "ink",
                "color": "#4A3A2D",
                "size": 5
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          }
        }
      },
      "qi": {
        "key": "qi",
        "glyph": "骑",
        "name": "骑兵",
        "role": "companion",
        "states": {
          "idle": {
            "unit": "骑",
            "unitKey": "qi",
            "trigger": "idle",
            "totalDuration": 2.4,
            "loop": true,
            "countsAsEffect": false,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 1.2,
                    "scale": 1.02
                  },
                  {
                    "t": 1.2,
                    "duration": 1.2,
                    "scale": 1
                  }
                ]
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": false,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "selected": {
            "unit": "骑",
            "unitKey": "qi",
            "trigger": "selected",
            "totalDuration": 0.28,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.12,
                    "scale": 1.1,
                    "color": "#C6973F",
                    "stroke": 3,
                    "advance": -4
                  },
                  {
                    "t": 0.12,
                    "duration": 0.16,
                    "scale": 1.04,
                    "color": "#C6973F",
                    "stroke": 2,
                    "advance": -2
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "select-ring",
                "params": {
                  "axis": "xy",
                  "amount": 0.04,
                  "from": 0,
                  "duration": 0.12,
                  "releaseAt": 0.12,
                  "releaseDuration": 0.16,
                  "ease": "outQuad",
                  "composite": "min"
                }
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "attack": {
            "unit": "骑",
            "unitKey": "qi",
            "trigger": "attack",
            "totalDuration": 0.32,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.05,
                    "scale": 1.18,
                    "color": "#C0392B",
                    "stroke": 2
                  },
                  {
                    "t": 0.05,
                    "duration": 0.09,
                    "glyphScaleX": 0.78,
                    "glyphScaleY": 1.02,
                    "advance": 22,
                    "color": "#A3342A"
                  },
                  {
                    "t": 0.14,
                    "duration": 0.18,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0,
                    "advance": 0
                  },
                  {
                    "t": 0.32,
                    "duration": 0,
                    "scaleX": 1,
                    "scaleY": 1,
                    "glyphScaleX": 1,
                    "glyphScaleY": 1
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "lance-charge",
                "params": {
                  "axis": "x",
                  "amount": 0.22,
                  "from": 0.05,
                  "duration": 0.09,
                  "releaseAt": 0.14,
                  "releaseDuration": 0.18,
                  "ease": "inOutQuad",
                  "composite": "min"
                }
              },
              {
                "type": "particle",
                "target": "muzzle",
                "emitAt": 0.1,
                "count": 6,
                "life": 0.26,
                "direction": "back",
                "speed": 260,
                "particleType": "dust",
                "color": "#241C17",
                "size": 5
              },
              {
                "type": "hit-feedback",
                "target": "enemy-label",
                "emitAt": 0.1,
                "offset": 4,
                "duration": 0.12,
                "particleCount": 5,
                "particleType": "ink",
                "particleLife": 0.14,
                "screenShake": 5,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "hit": {
            "unit": "骑",
            "unitKey": "qi",
            "trigger": "hit",
            "totalDuration": 0.18,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.06,
                    "scale": 0.94,
                    "color": "#C0392B",
                    "stroke": 2
                  },
                  {
                    "t": 0.06,
                    "duration": 0.12,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "hit-feedback",
                "target": "self",
                "emitAt": 0,
                "offset": 4,
                "duration": 0.12,
                "particleCount": 5,
                "particleType": "ink",
                "particleLife": 0.14,
                "screenShake": 5,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "death": {
            "unit": "骑",
            "unitKey": "qi",
            "trigger": "death",
            "totalDuration": 0.45,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.1,
                    "scale": 1.08,
                    "rot": 0.06,
                    "color": "#7D2119",
                    "stroke": 2
                  },
                  {
                    "t": 0.1,
                    "duration": 0.35,
                    "scale": 0.78,
                    "rot": 0.5,
                    "alpha": 0.12,
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "particle",
                "target": "body",
                "emitAt": 0.02,
                "count": 12,
                "life": 0.4,
                "direction": "radial",
                "speed": 150,
                "particleType": "ink",
                "color": "#4A3A2D",
                "size": 5
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          }
        }
      },
      "yun": {
        "key": "yun",
        "glyph": "云",
        "name": "赵云",
        "role": "hero",
        "states": {
          "idle": {
            "unit": "云",
            "unitKey": "yun",
            "trigger": "idle",
            "totalDuration": 2.4,
            "loop": true,
            "countsAsEffect": false,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 1.2,
                    "scale": 1.02
                  },
                  {
                    "t": 1.2,
                    "duration": 1.2,
                    "scale": 1
                  }
                ]
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": false,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "selected": {
            "unit": "云",
            "unitKey": "yun",
            "trigger": "selected",
            "totalDuration": 0.28,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.12,
                    "scale": 1.1,
                    "color": "#C6973F",
                    "stroke": 3,
                    "advance": -4
                  },
                  {
                    "t": 0.12,
                    "duration": 0.16,
                    "scale": 1.04,
                    "color": "#C6973F",
                    "stroke": 2,
                    "advance": -2
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "select-ring",
                "params": {
                  "axis": "xy",
                  "amount": 0.04,
                  "from": 0,
                  "duration": 0.12,
                  "releaseAt": 0.12,
                  "releaseDuration": 0.16,
                  "ease": "outQuad",
                  "composite": "min"
                }
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "attack": {
            "unit": "云",
            "unitKey": "yun",
            "trigger": "attack",
            "totalDuration": 0.26,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.04,
                    "scale": 1.1,
                    "color": "#C0392B",
                    "stroke": 3
                  },
                  {
                    "t": 0.04,
                    "duration": 0.1,
                    "glyphScaleX": 0.88,
                    "glyphScaleY": 1.02,
                    "advance": 12,
                    "color": "#A3342A"
                  },
                  {
                    "t": 0.14,
                    "duration": 0.12,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0,
                    "advance": 0
                  },
                  {
                    "t": 0.26,
                    "duration": 0,
                    "scaleX": 1,
                    "scaleY": 1,
                    "glyphScaleX": 1,
                    "glyphScaleY": 1
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "spear-sweep",
                "params": {
                  "axis": "x",
                  "amount": 0.12,
                  "from": 0.04,
                  "duration": 0.1,
                  "releaseAt": 0.14,
                  "releaseDuration": 0.12,
                  "ease": "inOutQuad",
                  "composite": "min"
                }
              },
              {
                "type": "particle",
                "target": "muzzle",
                "emitAt": 0.1,
                "count": 4,
                "life": 0.2,
                "direction": "forward",
                "speed": 240,
                "particleType": "dust",
                "color": "#241C17",
                "size": 5
              },
              {
                "type": "hit-feedback",
                "target": "enemy-label",
                "emitAt": 0.1,
                "offset": 3,
                "duration": 0.1,
                "particleCount": 4,
                "particleType": "ink",
                "particleLife": 0.12,
                "screenShake": 3,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "hit": {
            "unit": "云",
            "unitKey": "yun",
            "trigger": "hit",
            "totalDuration": 0.18,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.06,
                    "scale": 0.94,
                    "color": "#C0392B",
                    "stroke": 2
                  },
                  {
                    "t": 0.06,
                    "duration": 0.12,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "hit-feedback",
                "target": "self",
                "emitAt": 0,
                "offset": 3,
                "duration": 0.1,
                "particleCount": 4,
                "particleType": "ink",
                "particleLife": 0.12,
                "screenShake": 3,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "death": {
            "unit": "云",
            "unitKey": "yun",
            "trigger": "death",
            "totalDuration": 0.36,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.1,
                    "scale": 1.08,
                    "rot": 0.06,
                    "color": "#7D2119",
                    "stroke": 2
                  },
                  {
                    "t": 0.1,
                    "duration": 0.26,
                    "scale": 0.86,
                    "rot": 0.28,
                    "alpha": 0.12,
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "particle",
                "target": "body",
                "emitAt": 0.02,
                "count": 8,
                "life": 0.4,
                "direction": "radial",
                "speed": 150,
                "particleType": "ink",
                "color": "#4A3A2D",
                "size": 5
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          }
        }
      },
      "dou": {
        "key": "dou",
        "glyph": "斗",
        "name": "阿斗",
        "role": "escort",
        "states": {
          "idle": {
            "unit": "斗",
            "unitKey": "dou",
            "trigger": "idle",
            "totalDuration": 2.4,
            "loop": true,
            "countsAsEffect": false,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 1.2,
                    "scale": 1.02
                  },
                  {
                    "t": 1.2,
                    "duration": 1.2,
                    "scale": 1
                  }
                ]
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": false,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "selected": {
            "unit": "斗",
            "unitKey": "dou",
            "trigger": "selected",
            "totalDuration": 0.28,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.12,
                    "scale": 1.1,
                    "color": "#C6973F",
                    "stroke": 3,
                    "advance": -4
                  },
                  {
                    "t": 0.12,
                    "duration": 0.16,
                    "scale": 1.04,
                    "color": "#C6973F",
                    "stroke": 2,
                    "advance": -2
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "select-ring",
                "params": {
                  "axis": "xy",
                  "amount": 0.04,
                  "from": 0,
                  "duration": 0.12,
                  "releaseAt": 0.12,
                  "releaseDuration": 0.16,
                  "ease": "outQuad",
                  "composite": "min"
                }
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "attack": {
            "unit": "斗",
            "unitKey": "dou",
            "trigger": "attack",
            "totalDuration": 0.22,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.04,
                    "scale": 1.08,
                    "color": "#C0392B",
                    "stroke": 2
                  },
                  {
                    "t": 0.04,
                    "duration": 0.08,
                    "glyphScaleX": 0.92,
                    "glyphScaleY": 1.02,
                    "advance": 0,
                    "color": "#A3342A"
                  },
                  {
                    "t": 0.12,
                    "duration": 0.1,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0,
                    "advance": 0
                  },
                  {
                    "t": 0.22,
                    "duration": 0,
                    "scaleX": 1,
                    "scaleY": 1,
                    "glyphScaleX": 1,
                    "glyphScaleY": 1
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "fold-shake",
                "params": {
                  "axis": "x",
                  "amount": 0.08,
                  "from": 0.04,
                  "duration": 0.08,
                  "releaseAt": 0.12,
                  "releaseDuration": 0.1,
                  "ease": "inOutQuad",
                  "composite": "min"
                }
              },
              {
                "type": "particle",
                "target": "muzzle",
                "emitAt": 0.08,
                "count": 2,
                "life": 0.16,
                "direction": "radial",
                "speed": 90,
                "particleType": "ink",
                "color": "#241C17",
                "size": 4
              },
              {
                "type": "hit-feedback",
                "target": "enemy-label",
                "emitAt": 0.08,
                "offset": 2,
                "duration": 0.08,
                "particleCount": 3,
                "particleType": "ink",
                "particleLife": 0.1,
                "screenShake": 2,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "hit": {
            "unit": "斗",
            "unitKey": "dou",
            "trigger": "hit",
            "totalDuration": 0.18,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.06,
                    "scale": 0.94,
                    "color": "#C0392B",
                    "stroke": 2
                  },
                  {
                    "t": 0.06,
                    "duration": 0.12,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "hit-feedback",
                "target": "self",
                "emitAt": 0,
                "offset": 2,
                "duration": 0.08,
                "particleCount": 3,
                "particleType": "ink",
                "particleLife": 0.1,
                "screenShake": 2,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "death": {
            "unit": "斗",
            "unitKey": "dou",
            "trigger": "death",
            "totalDuration": 0.34,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.1,
                    "scale": 1.08,
                    "rot": 0.06,
                    "color": "#7D2119",
                    "stroke": 2
                  },
                  {
                    "t": 0.1,
                    "duration": 0.24000000000000002,
                    "scale": 0.88,
                    "rot": 0.24,
                    "alpha": 0.12,
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "particle",
                "target": "body",
                "emitAt": 0.02,
                "count": 6,
                "life": 0.4,
                "direction": "radial",
                "speed": 150,
                "particleType": "ink",
                "color": "#4A3A2D",
                "size": 5
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          }
        }
      },
      "dun": {
        "key": "dun",
        "glyph": "盾",
        "name": "盾卫",
        "role": "enemy",
        "states": {
          "idle": {
            "unit": "盾",
            "unitKey": "dun",
            "trigger": "idle",
            "totalDuration": 2.4,
            "loop": true,
            "countsAsEffect": false,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 1.2,
                    "scale": 1.02
                  },
                  {
                    "t": 1.2,
                    "duration": 1.2,
                    "scale": 1
                  }
                ]
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": false,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "selected": {
            "unit": "盾",
            "unitKey": "dun",
            "trigger": "selected",
            "totalDuration": 0.28,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.12,
                    "scale": 1.1,
                    "color": "#C6973F",
                    "stroke": 3,
                    "advance": -4
                  },
                  {
                    "t": 0.12,
                    "duration": 0.16,
                    "scale": 1.04,
                    "color": "#C6973F",
                    "stroke": 2,
                    "advance": -2
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "select-ring",
                "params": {
                  "axis": "xy",
                  "amount": 0.04,
                  "from": 0,
                  "duration": 0.12,
                  "releaseAt": 0.12,
                  "releaseDuration": 0.16,
                  "ease": "outQuad",
                  "composite": "min"
                }
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "attack": {
            "unit": "盾",
            "unitKey": "dun",
            "trigger": "attack",
            "totalDuration": 0.34,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.08,
                    "scale": 1.16,
                    "color": "#C0392B",
                    "stroke": 4
                  },
                  {
                    "t": 0.08,
                    "duration": 0.1,
                    "glyphScaleX": 0.9,
                    "glyphScaleY": 1.02,
                    "advance": 4,
                    "color": "#A3342A"
                  },
                  {
                    "t": 0.18,
                    "duration": 0.16,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0,
                    "advance": 0
                  },
                  {
                    "t": 0.34,
                    "duration": 0,
                    "scaleX": 1,
                    "scaleY": 1,
                    "glyphScaleX": 1,
                    "glyphScaleY": 1
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "shield-bash",
                "params": {
                  "axis": "x",
                  "amount": 0.1,
                  "from": 0.08,
                  "duration": 0.1,
                  "releaseAt": 0.18,
                  "releaseDuration": 0.16,
                  "ease": "inOutQuad",
                  "composite": "min"
                }
              },
              {
                "type": "particle",
                "target": "muzzle",
                "emitAt": 0.18,
                "count": 5,
                "life": 0.24,
                "direction": "radial",
                "speed": 200,
                "particleType": "dust",
                "color": "#241C17",
                "size": 6
              },
              {
                "type": "hit-feedback",
                "target": "enemy-label",
                "emitAt": 0.18,
                "offset": 3,
                "duration": 0.1,
                "particleCount": 5,
                "particleType": "ink",
                "particleLife": 0.12,
                "screenShake": 4,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "hit": {
            "unit": "盾",
            "unitKey": "dun",
            "trigger": "hit",
            "totalDuration": 0.18,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.06,
                    "scale": 0.94,
                    "color": "#C0392B",
                    "stroke": 2
                  },
                  {
                    "t": 0.06,
                    "duration": 0.12,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "hit-feedback",
                "target": "self",
                "emitAt": 0,
                "offset": 3,
                "duration": 0.1,
                "particleCount": 5,
                "particleType": "ink",
                "particleLife": 0.12,
                "screenShake": 4,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "death": {
            "unit": "盾",
            "unitKey": "dun",
            "trigger": "death",
            "totalDuration": 0.44,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.1,
                    "scale": 1.08,
                    "rot": 0.06,
                    "color": "#7D2119",
                    "stroke": 2
                  },
                  {
                    "t": 0.1,
                    "duration": 0.33999999999999997,
                    "scale": 0.82,
                    "rot": 0.36,
                    "alpha": 0.12,
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "particle",
                "target": "body",
                "emitAt": 0.02,
                "count": 12,
                "life": 0.4,
                "direction": "radial",
                "speed": 150,
                "particleType": "ink",
                "color": "#4A3A2D",
                "size": 5
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          }
        }
      },
      "du": {
        "key": "du",
        "glyph": "督",
        "name": "曹军都督",
        "role": "boss",
        "states": {
          "idle": {
            "unit": "督",
            "unitKey": "du",
            "trigger": "idle",
            "totalDuration": 2.4,
            "loop": true,
            "countsAsEffect": false,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 1.2,
                    "scale": 1.02
                  },
                  {
                    "t": 1.2,
                    "duration": 1.2,
                    "scale": 1
                  }
                ]
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": false,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "selected": {
            "unit": "督",
            "unitKey": "du",
            "trigger": "selected",
            "totalDuration": 0.28,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.12,
                    "scale": 1.1,
                    "color": "#C6973F",
                    "stroke": 3,
                    "advance": -4
                  },
                  {
                    "t": 0.12,
                    "duration": 0.16,
                    "scale": 1.04,
                    "color": "#C6973F",
                    "stroke": 2,
                    "advance": -2
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "select-ring",
                "params": {
                  "axis": "xy",
                  "amount": 0.04,
                  "from": 0,
                  "duration": 0.12,
                  "releaseAt": 0.12,
                  "releaseDuration": 0.16,
                  "ease": "outQuad",
                  "composite": "min"
                }
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "attack": {
            "unit": "督",
            "unitKey": "du",
            "trigger": "attack",
            "totalDuration": 0.4,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.1,
                    "scale": 1.22,
                    "color": "#C0392B",
                    "stroke": 5
                  },
                  {
                    "t": 0.1,
                    "duration": 0.12,
                    "glyphScaleX": 0.86,
                    "glyphScaleY": 1.02,
                    "advance": 8,
                    "color": "#A3342A"
                  },
                  {
                    "t": 0.22,
                    "duration": 0.18,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0,
                    "advance": 0
                  },
                  {
                    "t": 0.4,
                    "duration": 0,
                    "scaleX": 1,
                    "scaleY": 1,
                    "glyphScaleX": 1,
                    "glyphScaleY": 1
                  }
                ]
              },
              {
                "type": "glyph-deform",
                "target": "glyph",
                "effect": "banner-roar",
                "params": {
                  "axis": "x",
                  "amount": 0.14,
                  "from": 0.1,
                  "duration": 0.12,
                  "releaseAt": 0.22,
                  "releaseDuration": 0.18,
                  "ease": "inOutQuad",
                  "composite": "min"
                }
              },
              {
                "type": "particle",
                "target": "muzzle",
                "emitAt": 0.2,
                "count": 10,
                "life": 0.3,
                "direction": "radial",
                "speed": 260,
                "particleType": "ink",
                "color": "#241C17",
                "size": 8
              },
              {
                "type": "hit-feedback",
                "target": "enemy-label",
                "emitAt": 0.2,
                "offset": 3,
                "duration": 0.12,
                "particleCount": 8,
                "particleType": "ink",
                "particleLife": 0.16,
                "screenShake": 8,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "hit": {
            "unit": "督",
            "unitKey": "du",
            "trigger": "hit",
            "totalDuration": 0.18,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.06,
                    "scale": 0.94,
                    "color": "#C0392B",
                    "stroke": 2
                  },
                  {
                    "t": 0.06,
                    "duration": 0.12,
                    "scale": 1,
                    "color": "#241C17",
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "hit-feedback",
                "target": "self",
                "emitAt": 0,
                "offset": 3,
                "duration": 0.12,
                "particleCount": 8,
                "particleType": "ink",
                "particleLife": 0.16,
                "screenShake": 8,
                "axis": "both"
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          },
          "death": {
            "unit": "督",
            "unitKey": "du",
            "trigger": "death",
            "totalDuration": 0.6,
            "countsAsEffect": true,
            "layers": [
              {
                "type": "node-tween",
                "target": "glyph-node",
                "timeline": [
                  {
                    "t": 0,
                    "duration": 0.1,
                    "scale": 1.08,
                    "rot": 0.06,
                    "color": "#7D2119",
                    "stroke": 2
                  },
                  {
                    "t": 0.1,
                    "duration": 0.5,
                    "scale": 0.78,
                    "rot": 0.44,
                    "alpha": 0.12,
                    "stroke": 0
                  }
                ]
              },
              {
                "type": "particle",
                "target": "body",
                "emitAt": 0.02,
                "count": 18,
                "life": 0.4,
                "direction": "radial",
                "speed": 150,
                "particleType": "ink",
                "color": "#4A3A2D",
                "size": 5
              }
            ],
            "performance": {
              "maxSameTypeOnScreen": 20,
              "useObjectPool": true,
              "batchRequired": true,
              "countsAsEffect": true,
              "poolSize": {
                "arrow": 24,
                "ink": 64,
                "dust": 48
              }
            }
          }
        }
      }
    }
  };
});
