var $reinterpret_view = new DataView(new ArrayBuffer(8));
function $i64_reinterpret_f64(a) {
  $reinterpret_view.setBigUint64(0, BigInt.asUintN(64, a), false);
  return $reinterpret_view.getFloat64(0, false);
}
function _M0TP45forma6topopt3cmd6worker7Outline(param0, param1, param2, param3) {
  this.nx = param0;
  this.ny = param1;
  this.values = param2;
  this.data = param3;
}
function _M0TP45forma6topopt3cmd6worker5State(param0, param1, param2, param3) {
  this.problem = param0;
  this.session = param1;
  this.frame = param2;
  this.error = param3;
}
function _M0DTPB6ResultGssE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGssE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGssE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGssE2Ok.prototype.$tag = 1;
function _M0DTPB6ResultGRP35forma6topopt6design6DomainsE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP35forma6topopt6design6DomainsE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRP35forma6topopt6design6DomainsE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP35forma6topopt6design6DomainsE2Ok.prototype.$tag = 1;
function _M0DTPB6ResultGRP25forma6topopt7SessionsE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP25forma6topopt7SessionsE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRP25forma6topopt7SessionsE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP25forma6topopt7SessionsE2Ok.prototype.$tag = 1;
function _M0DTPB6ResultGRP35forma6topopt3fem6FactorsE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP35forma6topopt3fem6FactorsE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRP35forma6topopt3fem6FactorsE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP35forma6topopt3fem6FactorsE2Ok.prototype.$tag = 1;
function _M0DTPB6ResultGusE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGusE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGusE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGusE2Ok.prototype.$tag = 1;
function _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP35forma6topopt6design6UpdatesE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP35forma6topopt6design6UpdatesE2Ok.prototype.$tag = 1;
function _M0DTPB6ResultGRP35forma6topopt3fem8SolutionsE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP35forma6topopt3fem8SolutionsE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRP35forma6topopt3fem8SolutionsE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP35forma6topopt3fem8SolutionsE2Ok.prototype.$tag = 1;
function _M0DTPB6ResultGRP25forma6topopt5FramesE3Err(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP25forma6topopt5FramesE3Err.prototype.$tag = 0;
function _M0DTPB6ResultGRP25forma6topopt5FramesE2Ok(param0) {
  this._0 = param0;
}
_M0DTPB6ResultGRP25forma6topopt5FramesE2Ok.prototype.$tag = 1;
function $oob() {
  throw new Error("Index out of bounds");
}
class $PanicError extends Error {}
function $panic(message) {
  throw new $PanicError(message);
}
function _M0TPB13StringBuilder(param0) {
  this.val = param0;
}
function _M0TPC16string10StringView(param0, param1, param2) {
  this.str = param0;
  this.start = param1;
  this.end = param2;
}
var _M0FPB19int__to__string__js = (x, radix) => {
  return x.toString(radix);
};
function $make_array_len_and_init(a, b) {
  const arr = new Array(a);
  arr.fill(b);
  return arr;
}
function _M0TP35forma6topopt6design6Update(param0, param1) {
  this.x = param0;
  this.change = param1;
}
function _M0TP35forma6topopt6design6Domain(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10) {
  this.minimum = param0;
  this.capacity = param1;
  this.target = param2;
  this.mask = param3;
  this.row = param4;
  this.col = param5;
  this.weight = param6;
  this.offset = param7;
  this.dv = param8;
  this.allowance = param9;
  this.fill = param10;
}
function _M0TP35forma6topopt3fem6Factor(param0, param1, param2, param3, param4, param5) {
  this.nx = param0;
  this.rho = param1;
  this.fixed = param2;
  this.eq = param3;
  this.stride = param4;
  this.band = param5;
}
function _M0TP35forma6topopt3fem8Solution(param0, param1, param2, param3, param4, param5, param6) {
  this.displacement = param0;
  this.reaction = param1;
  this.ce = param2;
  this.stress = param3;
  this.compliance = param4;
  this.energy = param5;
  this.residual = param6;
}
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP25forma6topopt4LoadE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP25forma6topopt4Load(param0, param1) {
  this.force = param0;
  this.weight = param1;
}
function _M0TP25forma6topopt7Problem(param0, param1, param2, param3, param4, param5, param6) {
  this.nx = param0;
  this.ny = param1;
  this.budget = param2;
  this.radius = param3;
  this.mask = param4;
  this.fixed = param5;
  this.loads = param6;
}
function _M0TP25forma6topopt7Session(param0, param1, param2, param3, param4, param5) {
  this.problem = param0;
  this.domain = param1;
  this.reference = param2;
  this.x = param3;
  this.count = param4;
  this.done = param5;
}
function _M0TPB5ArrayGAdE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGdE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP25forma6topopt5Frame(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14, param15, param16, param17, param18, param19) {
  this.nx = param0;
  this.ny = param1;
  this.iteration = param2;
  this.volume = param3;
  this.capacity = param4;
  this.minimum = param5;
  this.compliance = param6;
  this.energy = param7;
  this.residual = param8;
  this.change = param9;
  this.density = param10;
  this.design = param11;
  this.gradient = param12;
  this.work = param13;
  this.displacement = param14;
  this.other_displacements = param15;
  this.reaction = param16;
  this.stress = param17;
  this.case_compliance = param18;
  this.converged = param19;
}
function _M0TP35forma6topopt7contour5Point(param0, param1) {
  this.x = param0;
  this.y = param1;
}
function _M0TPB5ArrayGRP35forma6topopt7contour5PointE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
var _M0FP45forma6topopt3cmd6worker7outline = new _M0TP45forma6topopt3cmd6worker7Outline(0, 0, [], "");
var _M0FP45forma6topopt3cmd6worker5state = new _M0TP45forma6topopt3cmd6worker5State(undefined, undefined, undefined, "");
var _M0FP35forma6topopt7contour3svgN6constrS987 = new _M0DTPB6ResultGssE3Err("Contour requires a matching grid of 1 to 12000 cells");
var _M0FP35forma6topopt7contour3svgN6constrS988 = new _M0DTPB6ResultGssE3Err("Contour threshold must be a finite fraction in [0, 1]");
var _M0FP35forma6topopt7contour3svgN6constrS989 = new _M0DTPB6ResultGssE3Err("Contour densities must be finite fractions in [0, 1]");
var _M0FP35forma6topopt7contour3svgN6constrS990 = new _M0DTPB6ResultGssE3Err("Open contour encountered");
var _M0FP35forma6topopt6design7prepareN6constrS476 = new _M0DTPB6ResultGRP35forma6topopt6design6DomainsE3Err("Mask length must equal nx * ny on a non-empty grid");
var _M0FP35forma6topopt6design7prepareN6constrS477 = new _M0DTPB6ResultGRP35forma6topopt6design6DomainsE3Err("Filter radius must be finite and between 1 and 5");
var _M0FP35forma6topopt6design7prepareN6constrS478 = new _M0DTPB6ResultGRP35forma6topopt6design6DomainsE3Err("Material budget must be a finite fraction in [0, 1]");
var _M0FP35forma6topopt6design7prepareN6constrS479 = new _M0DTPB6ResultGRP35forma6topopt6design6DomainsE3Err("Filter connectivity exceeds the index range");
var _M0FP25forma6topopt13start_2einnerN6constrS823 = new _M0DTPB6ResultGRP25forma6topopt7SessionsE3Err("invalid mesh or mask");
var _M0FP25forma6topopt13start_2einnerN6constrS824 = new _M0DTPB6ResultGRP25forma6topopt7SessionsE3Err("invalid material budget");
var _M0FP25forma6topopt13start_2einnerN6constrS825 = new _M0DTPB6ResultGRP25forma6topopt7SessionsE3Err("invalid boundary dimensions");
var _M0FP25forma6topopt13start_2einnerN6constrS826 = new _M0DTPB6ResultGRP25forma6topopt7SessionsE3Err("invalid load case");
var _M0FP25forma6topopt13start_2einnerN6constrS827 = new _M0DTPB6ResultGRP25forma6topopt7SessionsE3Err("non-finite force");
var _M0FP25forma6topopt13start_2einnerN6constrS828 = new _M0DTPB6ResultGRP25forma6topopt7SessionsE3Err("load has no free component");
var _M0FP25forma6topopt13start_2einnerN6constrS829 = new _M0DTPB6ResultGRP25forma6topopt7SessionsE3Err("load disconnected from supports");
var _M0FP35forma6topopt3fem14validate__meshN6constrS560 = "invalid or oversized Q4 grid";
var _M0FP35forma6topopt3fem14validate__meshN6constrS561 = "density or support dimensions do not match the grid";
var _M0FP35forma6topopt3fem14validate__meshN6constrS562 = "physical density must be finite and in [0, 1]";
var _M0FP35forma6topopt3fem14validate__meshN6constrS563 = "supports leave a rigid translation or rotation free";
var _M0FP35forma6topopt3fem14validate__meshN6constrS564 = "all degrees of freedom are constrained";
var _M0FP35forma6topopt3fem6factorN6constrS670 = new _M0DTPB6ResultGRP35forma6topopt3fem6FactorsE3Err("stiffness factor has a nonpositive or nonfinite pivot");
var _M0FP25forma6topopt18check__equilibriumN6constrS854 = new _M0DTPB6ResultGusE3Err("equilibrium residual exceeds 1e-8");
var _M0FP25forma6topopt18check__equilibriumN6constrS855 = new _M0DTPB6ResultGusE3Err("energy and external work disagree");
var _M0MP35forma6topopt6design6Domain7proposeN6constrS417 = new _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE3Err("OC requires one design and gradient value per cell");
var _M0MP35forma6topopt6design6Domain7proposeN6constrS418 = new _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE3Err("Budget cannot be reached within one move");
var _M0MP35forma6topopt6design6Domain7proposeN6constrS419 = new _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE3Err("OC multiplier could not be bracketed");
var _M0MP35forma6topopt6design6Domain7proposeN6constrS420 = new _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE3Err("OC failed its material budget check");
var _M0FP35forma6topopt3fem14validate__loadN6constrS683 = "force dimensions do not match the grid";
var _M0FP35forma6topopt3fem14validate__loadN6constrS684 = "nonfinite force";
var _M0FP35forma6topopt3fem14validate__loadN6constrS685 = "no load on a free degree of freedom";
var _M0FP35forma6topopt3fem7recoverN6constrS691 = new _M0DTPB6ResultGRP35forma6topopt3fem8SolutionsE3Err("nonfinite displacement");
var _M0FP35forma6topopt3fem7recoverN6constrS692 = new _M0DTPB6ResultGRP35forma6topopt3fem8SolutionsE3Err("prescribed displacement is not zero");
var _M0FP35forma6topopt3fem7recoverN6constrS693 = new _M0DTPB6ResultGRP35forma6topopt3fem8SolutionsE3Err("nonfinite element energy or stress");
var _M0FP35forma6topopt3fem7recoverN6constrS694 = new _M0DTPB6ResultGRP35forma6topopt3fem8SolutionsE3Err("nonfinite internal force");
var _M0FP35forma6topopt3fem7recoverN6constrS695 = new _M0DTPB6ResultGRP35forma6topopt3fem8SolutionsE3Err("nonfinite equilibrium diagnostic");
var _M0MP35forma6topopt3fem6Factor5solveN6constrS765 = new _M0DTPB6ResultGRP35forma6topopt3fem8SolutionsE3Err("nonpositive work or energy at working precision");
var _M0MP25forma6topopt7Session4stepN6constrS857 = new _M0DTPB6ResultGRP25forma6topopt5FramesE3Err("session already converged");
var _M0MP25forma6topopt7Session4stepN6constrS858 = new _M0DTPB6ResultGRP25forma6topopt5FramesE3Err("physical material outside bounds");
var _M0MP25forma6topopt7Session4stepN6constrS859 = new _M0DTPB6ResultGRP25forma6topopt5FramesE3Err("material budget exceeded");
var _M0MP25forma6topopt7Session4stepN6constrS860 = new _M0DTPB6ResultGRP25forma6topopt5FramesE3Err("physical load disconnected from supports");
var _M0MP25forma6topopt7Session4stepN6constrS861 = new _M0DTPB6ResultGRP25forma6topopt5FramesE3Err("non-finite element result");
var _M0MP25forma6topopt7Session4stepN6constrS862 = new _M0DTPB6ResultGRP25forma6topopt5FramesE3Err("non-finite weighted energy");
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGdEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPC15array10FixedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGAdEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPC15array10FixedArray12unsafe__blitGdE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPC15array10FixedArray12unsafe__blitGbE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPB18UninitializedArray12unsafe__blitGRP25forma6topopt4LoadE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGAdEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGdE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGdEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP25forma6topopt4LoadE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP25forma6topopt4LoadE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGdE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGdE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB13StringBuilder13write__objectGiE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGiE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB13StringBuilder13write__objectGdE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGdE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP25forma6topopt4LoadE(src, allocate_len, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP25forma6topopt4LoadE(src, allocate_len, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGiE(src, allocate_len, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGdE(src, allocate_len, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGdE(src, allocate_len, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPB13StringBuilder21StringBuilder_2einner(capacity) {
  return capacity >= 0 ? new _M0TPB13StringBuilder("") : $panic("capacity must be non-negative");
}
function _M0IPB13StringBuilderPB6Logger11write__char(self, ch) {
  self.val = `${self.val}${String.fromCodePoint(ch)}`;
}
function _M0IPB13StringBuilderPB6Logger13write__string(self, str) {
  self.val = `${self.val}${str}`;
}
function _M0IP016_24default__implPB2Eq10not__equalGORP35forma6topopt7contour5PointE(x, y) {
  return !_M0IPC16option6OptionPB2Eq5equalGRP35forma6topopt7contour5PointE(x, y);
}
function _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE(self, show) {
  show.method_table.method_0(show.self, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE(self, show) {
  show.method_table.method_0(show.self, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPC16string6String21clamped__view_2einner(self, start, end) {
  const len = self.length;
  let lo;
  if (start <= 0) {
    lo = 0;
  } else {
    if (start >= len) {
      lo = len;
    } else {
      let _tmp;
      const _p = self.charCodeAt(start);
      if (_p >= 56320 && _p <= 57343) {
        const _p$2 = self.charCodeAt(start - 1 | 0);
        _tmp = _p$2 >= 55296 && _p$2 <= 56319;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        lo = start + 1 | 0;
      } else {
        lo = start;
      }
    }
  }
  let hi;
  if (end === undefined) {
    hi = len;
  } else {
    const _Some = end;
    const _e = _Some;
    if (_e <= 0) {
      hi = 0;
    } else {
      if (_e >= len) {
        hi = len;
      } else {
        let _tmp;
        const _p = self.charCodeAt(_e);
        if (_p >= 56320 && _p <= 57343) {
          const _p$2 = self.charCodeAt(_e - 1 | 0);
          _tmp = _p$2 >= 55296 && _p$2 <= 56319;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          hi = _e - 1 | 0;
        } else {
          hi = _e;
        }
      }
    }
  }
  return lo >= hi ? new _M0TPC16string10StringView(self, lo, lo) : new _M0TPC16string10StringView(self, lo, hi);
}
function _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE(self, value, start, len) {
  _M0IPB13StringBuilderPB6Logger11write__view(self, _M0MPC16string6String21clamped__view_2einner(value, start, start + len | 0));
}
function _M0IP016_24default__implPB4Show6outputGiE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC13int3IntPB4Show10to__string(self));
}
function _M0IP016_24default__implPB4Show6outputGdE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC16double6DoublePB4Show10to__string(self));
}
function _M0MPC13int3Int18to__string_2einner(self, radix) {
  return _M0FPB19int__to__string__js(self, radix);
}
function _M0MPC15array10FixedArray5makeiGdE(length, value) {
  if (length <= 0) {
    return [];
  } else {
    const array = $make_array_len_and_init(length, value(0));
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < length) {
        if (i >>> 0 < array.length) {
          array[i] = value(i);
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return array;
  }
}
function _M0MPC16string10StringView9to__owned(self) {
  return self.str.substring(self.start, self.end);
}
function _M0IPB13StringBuilderPB6Logger11write__view(self, str) {
  self.val = `${self.val}${_M0MPC16string10StringView9to__owned(str)}`;
}
function _M0FPB23array__growth__capacity(current, len, required) {
  if (required < len) {
    $panic("Array capacity overflow");
  }
  const start = current === 0 ? 8 : current;
  let _tmp = start;
  while (true) {
    const space = _tmp;
    if (space < required) {
      const next = Math.imul(space, 2) | 0;
      if (next <= space) {
        return required;
      }
      _tmp = next;
      continue;
    } else {
      return space;
    }
  }
}
function _M0MPC15array5Array8capacityGRP25forma6topopt4LoadE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGdE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP25forma6topopt4LoadE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP25forma6topopt4LoadE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array14resize__bufferGiE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGiE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array14resize__bufferGdE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGdE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array7reallocGRP25forma6topopt4LoadE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP25forma6topopt4LoadE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP25forma6topopt4LoadE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array7reallocGdE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGdE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGdE(self, new_cap);
}
function _M0MPC15array5Array4pushGRP25forma6topopt4LoadE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP25forma6topopt4LoadE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0MPC15array5Array4pushGiE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGiE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0MPC15array5Array4pushGdE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGdE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0IPC13int3IntPB4Show10to__string(self) {
  return _M0MPC13int3Int18to__string_2einner(self, 10);
}
function _M0IPC16option6OptionPB2Eq5equalGRP35forma6topopt7contour5PointE(self, other) {
  if (self === undefined) {
    return other === undefined;
  } else {
    const _Some = self;
    const _x = _Some;
    if (other === undefined) {
      return false;
    } else {
      const _Some$2 = other;
      const _y = _Some$2;
      return _x.x === _y.x && _x.y === _y.y;
    }
  }
}
function _M0MPC15array10FixedArray23unsafe__make__and__blitGiE(src, allocate_len, init, src_offset, dst_offset, blit_len) {
  const dst = $make_array_len_and_init(allocate_len, init);
  _M0MPC15array10FixedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPC15array10FixedArray23unsafe__make__and__blitGdE(src, allocate_len, init, src_offset, dst_offset, blit_len) {
  const dst = $make_array_len_and_init(allocate_len, init);
  _M0MPC15array10FixedArray12unsafe__blitGdE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPC15array10FixedArray23unsafe__make__and__blitGbE(src, allocate_len, init, src_offset, dst_offset, blit_len) {
  const dst = $make_array_len_and_init(allocate_len, init);
  _M0MPC15array10FixedArray12unsafe__blitGbE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPC15array10FixedArray23make__and__blit_2einnerGiE(src, allocate_len, init, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPC15array10FixedArray23unsafe__make__and__blitGiE(src, allocate_len, init, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPC15array10FixedArray23make__and__blit_2einnerGdE(src, allocate_len, init, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPC15array10FixedArray23unsafe__make__and__blitGdE(src, allocate_len, init, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPC15array10FixedArray23make__and__blit_2einnerGbE(src, allocate_len, init, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPC15array10FixedArray23unsafe__make__and__blitGbE(src, allocate_len, init, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPC15array10FixedArray4copyGiE(self) {
  const len = self.length;
  return len === 0 ? [] : _M0MPC15array10FixedArray23make__and__blit_2einnerGiE(self, len, 0 >>> 0 < self.length ? self[0] : $oob(), len, 0, 0);
}
function _M0MPC15array10FixedArray4copyGdE(self) {
  const len = self.length;
  return len === 0 ? [] : _M0MPC15array10FixedArray23make__and__blit_2einnerGdE(self, len, 0 >>> 0 < self.length ? self[0] : $oob(), len, 0, 0);
}
function _M0MPC15array10FixedArray4copyGbE(self) {
  const len = self.length;
  return len === 0 ? [] : _M0MPC15array10FixedArray23make__and__blit_2einnerGbE(self, len, 0 >>> 0 < self.length ? self[0] : $oob(), len, 0, 0);
}
function _M0MPC16double6Double7to__int(self) {
  return self !== self ? 0 : self >= 2147483647 ? 2147483647 : self <= -2147483648 ? -2147483648 : self | 0;
}
function _M0MPC16double6Double3min(self, other) {
  return self !== self ? other : other !== other ? self : self < other ? self : other;
}
function _M0MPC16double6Double3max(self, other) {
  return self !== self ? other : other !== other ? self : self > other ? self : other;
}
function _M0IPC16double6DoublePB4Show10to__string(self) {
  return String(self);
}
function _M0MPC15array5Array4lastGRP25forma6topopt4LoadE(self) {
  if (self.len === 0) {
    return undefined;
  } else {
    const _bind = self.len - 1 | 0;
    const _last = self.buf[_bind];
    return _last;
  }
}
function _M0FP35forma6topopt6design6update(previous, next) {
  let change = 0;
  const _bind = previous.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      change = _M0MPC16double6Double3max(change, Math.abs((i >>> 0 < previous.length ? previous[i] : $oob()) - (i >>> 0 < next.length ? next[i] : $oob())));
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP35forma6topopt6design6Update(next, change);
}
function _M0MP35forma6topopt6design6Domain12volume__cost(self, x) {
  let total = 0;
  let lost = 0;
  const _bind = x.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      const _tmp$2 = self.dv;
      const v = (i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob()) * (i >>> 0 < x.length ? x[i] : $oob()) - lost;
      const next = total + v;
      lost = next - total - v;
      total = next;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return total;
}
function _M0MP35forma6topopt6design6Domain7proposeN8evaluateS416(_env, price) {
  const trial = _env._6;
  const n = _env._5;
  const lower = _env._4;
  const self = _env._3;
  const upper = _env._2;
  const x = _env._1;
  const drive = _env._0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      if ((i >>> 0 < drive.length ? drive[i] : $oob()) > 0) {
        const value = (i >>> 0 < x.length ? x[i] : $oob()) * Math.sqrt((i >>> 0 < drive.length ? drive[i] : $oob()) / price);
        if (i >>> 0 < trial.length) {
          trial[i] = _M0MPC16double6Double3min(_M0MPC16double6Double3max(value, i >>> 0 < lower.length ? lower[i] : $oob()), i >>> 0 < upper.length ? upper[i] : $oob());
        } else {
          $oob();
        }
      } else {
        if (i >>> 0 < trial.length) {
          trial[i] = i >>> 0 < lower.length ? lower[i] : $oob();
        } else {
          $oob();
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MP35forma6topopt6design6Domain12volume__cost(self, trial);
}
function _M0MP35forma6topopt6design6Domain7propose(self, x, gradient, reference) {
  const n = self.mask.length;
  if (x.length !== n || gradient.length !== n) {
    return _M0MP35forma6topopt6design6Domain7proposeN6constrS417;
  }
  const lower = $make_array_len_and_init(n, 0);
  const upper = $make_array_len_and_init(n, 0);
  const drive = $make_array_len_and_init(n, 0);
  const trial = $make_array_len_and_init(n, 0);
  let scale = 0;
  if (!reference) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < n) {
        let _tmp$2;
        const _tmp$3 = self.mask;
        if ((i >>> 0 < _tmp$3.length ? _tmp$3[i] : $oob()) === 0) {
          _tmp$2 = (i >>> 0 < x.length ? x[i] : $oob()) > 0;
        } else {
          _tmp$2 = false;
        }
        if (_tmp$2) {
          scale = _M0MPC16double6Double3max(scale, -(i >>> 0 < gradient.length ? gradient[i] : $oob()));
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
  }
  if (scale === 0) {
    scale = 1;
  }
  let peak = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      _L: {
        const xi = i >>> 0 < x.length ? x[i] : $oob();
        let _tmp$2;
        if (!(xi >= _M0FPB18double__min__value && xi <= _M0FPB18double__max__value)) {
          _tmp$2 = true;
        } else {
          let _tmp$3;
          if (xi < 0) {
            _tmp$3 = true;
          } else {
            let _tmp$4;
            if (xi > 1) {
              _tmp$4 = true;
            } else {
              const _p = i >>> 0 < gradient.length ? gradient[i] : $oob();
              _tmp$4 = !(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value);
            }
            _tmp$3 = _tmp$4;
          }
          _tmp$2 = _tmp$3;
        }
        if (_tmp$2) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "Invalid design or gradient at cell ";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, i);
          return new _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE3Err(_string_builder.val);
        }
        const _tmp$3 = self.mask;
        const _bind = i >>> 0 < _tmp$3.length ? _tmp$3[i] : $oob();
        switch (_bind) {
          case 1: {
            break _L;
          }
          case 2: {
            if (i >>> 0 < lower.length) {
              lower[i] = 1;
            } else {
              $oob();
            }
            if (i >>> 0 < upper.length) {
              upper[i] = 1;
            } else {
              $oob();
            }
            if (i >>> 0 < trial.length) {
              trial[i] = 1;
            } else {
              $oob();
            }
            break;
          }
          default: {
            if (i >>> 0 < lower.length) {
              lower[i] = _M0MPC16double6Double3max(xi - 0.2, 0);
            } else {
              $oob();
            }
            if (i >>> 0 < upper.length) {
              upper[i] = _M0MPC16double6Double3min(xi + 0.2, 1);
            } else {
              $oob();
            }
            if (xi > 0 && (i >>> 0 < gradient.length ? gradient[i] : $oob()) < 0) {
              const _tmp$4 = -(i >>> 0 < gradient.length ? gradient[i] : $oob()) / scale;
              const _tmp$5 = self.dv;
              if (i >>> 0 < drive.length) {
                drive[i] = _tmp$4 / (i >>> 0 < _tmp$5.length ? _tmp$5[i] : $oob());
              } else {
                $oob();
              }
            }
            const _p = i >>> 0 < drive.length ? drive[i] : $oob();
            if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p$2 = "OC gradient scale overflow at cell ";
              _string_builder.val = `${_string_builder.val}${_p$2}`;
              _M0MPB13StringBuilder13write__objectGiE(_string_builder, i);
              return new _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE3Err(_string_builder.val);
            }
            peak = _M0MPC16double6Double3max(peak, i >>> 0 < drive.length ? drive[i] : $oob());
            if (i >>> 0 < trial.length) {
              trial[i] = (i >>> 0 < drive.length ? drive[i] : $oob()) > 0 ? (i >>> 0 < upper.length ? upper[i] : $oob()) : (i >>> 0 < gradient.length ? gradient[i] : $oob()) === 0 ? xi : i >>> 0 < lower.length ? lower[i] : $oob();
            } else {
              $oob();
            }
          }
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const limit = self.allowance;
  const tolerance = 1e-13 * (n + 0);
  const least = _M0MP35forma6topopt6design6Domain12volume__cost(self, lower);
  if (least > limit + tolerance) {
    return _M0MP35forma6topopt6design6Domain7proposeN6constrS418;
  }
  if (least >= limit) {
    return new _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE2Ok(_M0FP35forma6topopt6design6update(x, lower));
  }
  if ((!reference || peak === 0) && _M0MP35forma6topopt6design6Domain12volume__cost(self, trial) <= limit) {
    return new _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE2Ok(_M0FP35forma6topopt6design6update(x, trial));
  }
  if (peak === 0) {
    return new _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE2Ok(_M0FP35forma6topopt6design6update(x, lower));
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < n) {
      if ((i >>> 0 < drive.length ? drive[i] : $oob()) === 0) {
        if (i >>> 0 < trial.length) {
          trial[i] = i >>> 0 < lower.length ? lower[i] : $oob();
        } else {
          $oob();
        }
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (_M0MP35forma6topopt6design6Domain12volume__cost(self, trial) <= limit) {
    return new _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE2Ok(_M0FP35forma6topopt6design6update(x, trial));
  }
  const _env = { _0: drive, _1: x, _2: upper, _3: self, _4: lower, _5: n, _6: trial };
  let lo = 0;
  let hi = reference ? 1000000000 : peak;
  while (true) {
    if (_M0MP35forma6topopt6design6Domain7proposeN8evaluateS416(_env, hi) > limit) {
      hi = hi * 2;
      const _p = hi;
      if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
        return _M0MP35forma6topopt6design6Domain7proposeN6constrS419;
      }
      continue;
    } else {
      break;
    }
  }
  const accuracy = reference ? 0.001 : 1e-11;
  let _tmp$3 = 0;
  while (true) {
    const _ = _tmp$3;
    if (_ < 128) {
      const price = lo + (hi - lo) * 0.5;
      if (price <= lo || price >= hi) {
        break;
      }
      if (_M0MP35forma6topopt6design6Domain7proposeN8evaluateS416(_env, price) > limit) {
        lo = price;
      } else {
        hi = price;
      }
      if (hi - lo <= accuracy * hi + accuracy * lo) {
        break;
      }
      _tmp$3 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!reference) {
    const used = _M0MP35forma6topopt6design6Domain7proposeN8evaluateS416(_env, hi);
    if (used > limit + tolerance) {
      return _M0MP35forma6topopt6design6Domain7proposeN6constrS420;
    }
  }
  return new _M0DTPB6ResultGRP35forma6topopt6design6UpdatesE2Ok(_M0FP35forma6topopt6design6update(x, trial));
}
function _M0FP35forma6topopt6design3sum(values) {
  let total = 0;
  let lost = 0;
  const _bind = values.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const v = values[_];
      const corrected = v - lost;
      const next = total + corrected;
      lost = next - total - corrected;
      total = next;
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return total;
}
function _M0FP35forma6topopt6design7prepare(nx, ny, radius, budget, mask) {
  if (nx < 1 || (ny < 1 || (nx > (mask.length / ny | 0) || (Math.imul(nx, ny) | 0) !== mask.length))) {
    return _M0FP35forma6topopt6design7prepareN6constrS476;
  }
  if (!(radius >= _M0FPB18double__min__value && radius <= _M0FPB18double__max__value) || (radius < 1 || radius > 5)) {
    return _M0FP35forma6topopt6design7prepareN6constrS477;
  }
  if (!(budget >= _M0FPB18double__min__value && budget <= _M0FPB18double__max__value) || (budget < 0 || budget > 1)) {
    return _M0FP35forma6topopt6design7prepareN6constrS478;
  }
  const n = mask.length;
  const reach = _M0MPC16double6Double7to__int(radius);
  const side = (Math.imul(2, reach) | 0) + 1 | 0;
  const upper = Math.imul(side, side) | 0;
  if (n > (2147483647 / upper | 0)) {
    return _M0FP35forma6topopt6design7prepareN6constrS479;
  }
  const stencil = _M0MPC15array10FixedArray5makeiGdE(upper, (k) => {
    const dx = (k % side | 0) - reach | 0;
    const dy = (k / side | 0) - reach | 0;
    return _M0MPC16double6Double3max(radius - Math.sqrt(((Math.imul(dx, dx) | 0) + (Math.imul(dy, dy) | 0) | 0) + 0), 0);
  });
  const row = $make_array_len_and_init(n + 1 | 0, 0);
  const offset = $make_array_len_and_init(n, 0);
  const normal = $make_array_len_and_init(n, 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      _L: {
        const _tmp$2 = i + 1 | 0;
        if (_tmp$2 >>> 0 < row.length) {
          row[_tmp$2] = i >>> 0 < row.length ? row[i] : $oob();
        } else {
          $oob();
        }
        const _bind = i >>> 0 < mask.length ? mask[i] : $oob();
        switch (_bind) {
          case 1: {
            break _L;
          }
          case 2: {
            if (i >>> 0 < offset.length) {
              offset[i] = 1;
            } else {
              $oob();
            }
            break _L;
          }
          case 0: {
            break;
          }
          default: {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "Unknown mask value at cell ";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGiE(_string_builder, i);
            return new _M0DTPB6ResultGRP35forma6topopt6design6DomainsE3Err(_string_builder.val);
          }
        }
        const x = i % nx | 0;
        const y = i / nx | 0;
        let _tmp$3 = 0;
        while (true) {
          const k = _tmp$3;
          if (k < upper) {
            _L$2: {
              const w = k >>> 0 < stencil.length ? stencil[k] : $oob();
              if (w === 0) {
                break _L$2;
              }
              const u = (x + (k % side | 0) | 0) - reach | 0;
              const v = (y + (k / side | 0) | 0) - reach | 0;
              if (u < 0 || (u >= nx || (v < 0 || v >= ny))) {
                break _L$2;
              }
              if (i >>> 0 < normal.length) {
                normal[i] = (i >>> 0 < normal.length ? normal[i] : $oob()) + w;
              } else {
                $oob();
              }
              const _tmp$4 = (Math.imul(v, nx) | 0) + u | 0;
              const _bind$2 = _tmp$4 >>> 0 < mask.length ? mask[_tmp$4] : $oob();
              switch (_bind$2) {
                case 0: {
                  const _index_4 = i + 1 | 0;
                  if (_index_4 >>> 0 < row.length) {
                    row[_index_4] = (_index_4 >>> 0 < row.length ? row[_index_4] : $oob()) + 1 | 0;
                  } else {
                    $oob();
                  }
                  break;
                }
                case 2: {
                  if (i >>> 0 < offset.length) {
                    offset[i] = (i >>> 0 < offset.length ? offset[i] : $oob()) + w;
                  } else {
                    $oob();
                  }
                  break;
                }
              }
              break _L$2;
            }
            _tmp$3 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (i >>> 0 < offset.length) {
          offset[i] = (i >>> 0 < offset.length ? offset[i] : $oob()) / (i >>> 0 < normal.length ? normal[i] : $oob());
        } else {
          $oob();
        }
        break _L;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const col = $make_array_len_and_init(n >>> 0 < row.length ? row[n] : $oob(), 0);
  const weight = $make_array_len_and_init(n >>> 0 < row.length ? row[n] : $oob(), 0);
  const dv = $make_array_len_and_init(n, 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < n) {
      _L: {
        if ((i >>> 0 < mask.length ? mask[i] : $oob()) !== 0) {
          break _L;
        }
        const x = i % nx | 0;
        const y = i / nx | 0;
        let p = i >>> 0 < row.length ? row[i] : $oob();
        let _tmp$3 = 0;
        while (true) {
          const k = _tmp$3;
          if (k < upper) {
            _L$2: {
              if ((k >>> 0 < stencil.length ? stencil[k] : $oob()) === 0) {
                break _L$2;
              }
              const u = (x + (k % side | 0) | 0) - reach | 0;
              const v = (y + (k / side | 0) | 0) - reach | 0;
              if (u < 0 || (u >= nx || (v < 0 || v >= ny))) {
                break _L$2;
              }
              const j = (Math.imul(v, nx) | 0) + u | 0;
              if ((j >>> 0 < mask.length ? mask[j] : $oob()) === 0) {
                const w = (k >>> 0 < stencil.length ? stencil[k] : $oob()) / (i >>> 0 < normal.length ? normal[i] : $oob());
                const _tmp$4 = p;
                if (_tmp$4 >>> 0 < col.length) {
                  col[_tmp$4] = j;
                } else {
                  $oob();
                }
                const _tmp$5 = p;
                if (_tmp$5 >>> 0 < weight.length) {
                  weight[_tmp$5] = w;
                } else {
                  $oob();
                }
                if (j >>> 0 < dv.length) {
                  dv[j] = (j >>> 0 < dv.length ? dv[j] : $oob()) + w;
                } else {
                  $oob();
                }
                p = p + 1 | 0;
              }
              break _L$2;
            }
            _tmp$3 = k + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const floor = _M0FP35forma6topopt6design3sum(offset);
  const span = _M0FP35forma6topopt6design3sum(dv);
  const minimum = floor / (n + 0);
  const capacity = _M0MPC16double6Double3min((floor + span) / (n + 0), 1);
  if (budget < minimum) {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "Budget ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGdE(_string_builder, budget);
    const _p$2 = " is below the minimum physical fraction ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGdE(_string_builder, minimum);
    return new _M0DTPB6ResultGRP35forma6topopt6design6DomainsE3Err(_string_builder.val);
  }
  const target = _M0MPC16double6Double3min(budget, capacity);
  const allowance = target === capacity ? span : _M0MPC16double6Double3max(target * (n + 0) - floor, 0);
  const fill = span > 0 ? _M0MPC16double6Double3min(allowance / span, 1) : 0;
  return new _M0DTPB6ResultGRP35forma6topopt6design6DomainsE2Ok(new _M0TP35forma6topopt6design6Domain(minimum, capacity, target, _M0MPC15array10FixedArray4copyGiE(mask), row, col, weight, offset, dv, allowance, fill));
}
function _M0MP35forma6topopt6design6Domain7initial(self) {
  return _M0MPC15array10FixedArray5makeiGdE(self.mask.length, (i) => {
    const _tmp = self.mask;
    const _bind = i >>> 0 < _tmp.length ? _tmp[i] : $oob();
    switch (_bind) {
      case 1: {
        return 0;
      }
      case 2: {
        return 1;
      }
      default: {
        return self.fill;
      }
    }
  });
}
function _M0MP35forma6topopt6design6Domain8physical(self, x) {
  if (x.length === self.mask.length) {
    const rho = _M0MPC15array10FixedArray4copyGdE(self.offset);
    const _bind = rho.length;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        let r = i >>> 0 < rho.length ? rho[i] : $oob();
        const _tmp$2 = self.row;
        const _bind$2 = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
        const _tmp$3 = self.row;
        const _tmp$4 = i + 1 | 0;
        const _bind$3 = _tmp$4 >>> 0 < _tmp$3.length ? _tmp$3[_tmp$4] : $oob();
        let _tmp$5 = _bind$2;
        while (true) {
          const p = _tmp$5;
          if (p < _bind$3) {
            const _tmp$6 = r;
            const _tmp$7 = self.weight;
            const _tmp$8 = p >>> 0 < _tmp$7.length ? _tmp$7[p] : $oob();
            const _tmp$9 = self.col;
            const _tmp$10 = p >>> 0 < _tmp$9.length ? _tmp$9[p] : $oob();
            r = _tmp$6 + _tmp$8 * (_tmp$10 >>> 0 < x.length ? x[_tmp$10] : $oob());
            _tmp$5 = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (i >>> 0 < rho.length) {
          rho[i] = _M0MPC16double6Double3min(r, 1);
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return rho;
  } else {
    return $panic("Wrong design length");
  }
}
function _M0MP35forma6topopt6design6Domain7adjoint(self, g) {
  if (g.length === self.mask.length) {
    const grad = $make_array_len_and_init(g.length, 0);
    const _bind = g.length;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        const _tmp$2 = self.row;
        const _bind$2 = i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob();
        const _tmp$3 = self.row;
        const _tmp$4 = i + 1 | 0;
        const _bind$3 = _tmp$4 >>> 0 < _tmp$3.length ? _tmp$3[_tmp$4] : $oob();
        let _tmp$5 = _bind$2;
        while (true) {
          const p = _tmp$5;
          if (p < _bind$3) {
            const _tmp$6 = self.col;
            const _index_12 = p >>> 0 < _tmp$6.length ? _tmp$6[p] : $oob();
            const _tmp$7 = _index_12 >>> 0 < grad.length ? grad[_index_12] : $oob();
            const _tmp$8 = self.weight;
            if (_index_12 >>> 0 < grad.length) {
              grad[_index_12] = _tmp$7 + (p >>> 0 < _tmp$8.length ? _tmp$8[p] : $oob()) * (i >>> 0 < g.length ? g[i] : $oob());
            } else {
              $oob();
            }
            _tmp$5 = p + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return grad;
  } else {
    return $panic("Wrong gradient length");
  }
}
function _M0FP35forma6topopt3fem14validate__mesh(nx, ny, rho, fixed) {
  if (nx < 1 || (ny < 1 || (nx > (32768 / ny | 0) || (nx < ny ? nx : ny) > 128))) {
    return _M0FP35forma6topopt3fem14validate__meshN6constrS560;
  }
  if (rho.length !== (Math.imul(nx, ny) | 0) || fixed.length !== (Math.imul(Math.imul(2, nx + 1 | 0) | 0, ny + 1 | 0) | 0)) {
    return _M0FP35forma6topopt3fem14validate__meshN6constrS561;
  }
  const _bind = rho.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const d = rho[_];
      if (!(d >= _M0FPB18double__min__value && d <= _M0FPB18double__max__value) || (d < 0 || d > 1)) {
        return _M0FP35forma6topopt3fem14validate__meshN6constrS562;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let first_y = -1;
  let first_x = -1;
  let anchored = false;
  let free = false;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < (fixed.length / 2 | 0)) {
      const _tmp$3 = Math.imul(2, i) | 0;
      if (_tmp$3 >>> 0 < fixed.length ? fixed[_tmp$3] : $oob()) {
        const y = i / (nx + 1 | 0) | 0;
        if (first_y >= 0 && first_y !== y) {
          anchored = true;
        }
        first_y = y;
      } else {
        free = true;
      }
      const _tmp$4 = (Math.imul(2, i) | 0) + 1 | 0;
      if (_tmp$4 >>> 0 < fixed.length ? fixed[_tmp$4] : $oob()) {
        const x = i % (nx + 1 | 0) | 0;
        if (first_x >= 0 && first_x !== x) {
          anchored = true;
        }
        first_x = x;
      } else {
        free = true;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (first_y < 0 || (first_x < 0 || !anchored)) {
    return _M0FP35forma6topopt3fem14validate__meshN6constrS563;
  }
  if (!free) {
    return _M0FP35forma6topopt3fem14validate__meshN6constrS564;
  }
  return undefined;
}
function _M0FP35forma6topopt3fem13unit__element() {
  const sx = [-1, 1, 1, -1];
  const sy = [-1, -1, 1, 1];
  const a = 1 / Math.sqrt(3);
  const k = $make_array_len_and_init(64, 0);
  const ex = $make_array_len_and_init(8, 0);
  const ey = $make_array_len_and_init(8, 0);
  const g = $make_array_len_and_init(8, 0);
  let _bind_buf = [-a, a];
  let _bind_len = 2;
  const _bind = _bind_len;
  const _bind$2 = _bind_buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const xi = _bind$2[_];
      let _bind_buf$2 = [-a, a];
      let _bind_len$2 = 2;
      const _bind$3 = _bind_len$2;
      const _bind$4 = _bind_buf$2;
      let _tmp$2 = 0;
      while (true) {
        const _$2 = _tmp$2;
        if (_$2 < _bind$3) {
          const eta = _bind$4[_$2];
          let _tmp$3 = 0;
          while (true) {
            const node = _tmp$3;
            if (node < 4) {
              const x = Math.imul(2, node) | 0;
              const y = x + 1 | 0;
              if (x >>> 0 < ex.length) {
                ex[x] = 0.5 * (node >>> 0 < sx.length ? sx[node] : $oob()) * (1 + (node >>> 0 < sy.length ? sy[node] : $oob()) * eta);
              } else {
                $oob();
              }
              if (y >>> 0 < ey.length) {
                ey[y] = 0.5 * (node >>> 0 < sy.length ? sy[node] : $oob()) * (1 + (node >>> 0 < sx.length ? sx[node] : $oob()) * xi);
              } else {
                $oob();
              }
              if (x >>> 0 < g.length) {
                g[x] = y >>> 0 < ey.length ? ey[y] : $oob();
              } else {
                $oob();
              }
              if (y >>> 0 < g.length) {
                g[y] = x >>> 0 < ex.length ? ex[x] : $oob();
              } else {
                $oob();
              }
              _tmp$3 = node + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          let _tmp$4 = 0;
          while (true) {
            const i = _tmp$4;
            if (i < 8) {
              let _tmp$5 = i;
              while (true) {
                const j = _tmp$5;
                if (j < 8) {
                  const normal = (i >>> 0 < ex.length ? ex[i] : $oob()) * ((j >>> 0 < ex.length ? ex[j] : $oob()) + 0.3 * (j >>> 0 < ey.length ? ey[j] : $oob())) + (i >>> 0 < ey.length ? ey[i] : $oob()) * ((j >>> 0 < ey.length ? ey[j] : $oob()) + 0.3 * (j >>> 0 < ex.length ? ex[j] : $oob()));
                  const shear = 0.35 * (i >>> 0 < g.length ? g[i] : $oob()) * (j >>> 0 < g.length ? g[j] : $oob());
                  const _index_2 = (Math.imul(8, i) | 0) + j | 0;
                  if (_index_2 >>> 0 < k.length) {
                    k[_index_2] = (_index_2 >>> 0 < k.length ? k[_index_2] : $oob()) + 0.25 * (normal + shear) / 0.91;
                  } else {
                    $oob();
                  }
                  _tmp$5 = j + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              _tmp$4 = i + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          _tmp$2 = _$2 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < 8) {
      let _tmp$3 = 0;
      while (true) {
        const j = _tmp$3;
        if (j < i) {
          const _tmp$4 = (Math.imul(8, i) | 0) + j | 0;
          const _tmp$5 = (Math.imul(8, j) | 0) + i | 0;
          if (_tmp$4 >>> 0 < k.length) {
            k[_tmp$4] = _tmp$5 >>> 0 < k.length ? k[_tmp$5] : $oob();
          } else {
            $oob();
          }
          _tmp$3 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return k;
}
function _M0FP35forma6topopt3fem8assemble(nx, rho, eq, count, stride) {
  const band = $make_array_len_and_init(Math.imul(stride, count) | 0, 0);
  const ke = _M0FP35forma6topopt3fem13unit__element();
  const p = Math.imul(2, nx + 1 | 0) | 0;
  const offsets = [0, 1, 2, 3, p + 2 | 0, p + 3 | 0, p, p + 1 | 0];
  const rows = $make_array_len_and_init(8, 0);
  let _tmp = 0;
  while (true) {
    const e = _tmp;
    if (e < rho.length) {
      const top = Math.imul(2, e + (e / nx | 0) | 0) | 0;
      const _p = e >>> 0 < rho.length ? rho[e] : $oob();
      const young = 1e-09 + 0.999999999 * _p * _p * _p;
      let _tmp$2 = 0;
      while (true) {
        const j = _tmp$2;
        if (j < 8) {
          const _tmp$3 = top + (j >>> 0 < offsets.length ? offsets[j] : $oob()) | 0;
          if (j >>> 0 < rows.length) {
            rows[j] = _tmp$3 >>> 0 < eq.length ? eq[_tmp$3] : $oob();
          } else {
            $oob();
          }
          _tmp$2 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      let _tmp$3 = 0;
      while (true) {
        const i = _tmp$3;
        if (i < 8) {
          const r = i >>> 0 < rows.length ? rows[i] : $oob();
          if (r >= 0) {
            const base = Math.imul(r, stride) | 0;
            let _tmp$4 = 0;
            while (true) {
              const j = _tmp$4;
              if (j < 8) {
                const d = (j >>> 0 < rows.length ? rows[j] : $oob()) - r | 0;
                if (d >= 0) {
                  const _index_4 = base + d | 0;
                  const _tmp$5 = _index_4 >>> 0 < band.length ? band[_index_4] : $oob();
                  const _tmp$6 = (Math.imul(8, i) | 0) + j | 0;
                  if (_index_4 >>> 0 < band.length) {
                    band[_index_4] = _tmp$5 + young * (_tmp$6 >>> 0 < ke.length ? ke[_tmp$6] : $oob());
                  } else {
                    $oob();
                  }
                }
                _tmp$4 = j + 1 | 0;
                continue;
              } else {
                break;
              }
            }
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = e + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return band;
}
function _M0FP35forma6topopt3fem9decompose(a, n, stride) {
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const row = Math.imul(i, stride) | 0;
      const _p = n - i | 0;
      const stop = stride < _p ? stride : _p;
      const pivot = row >>> 0 < a.length ? a[row] : $oob();
      if (pivot <= 0 || !(pivot >= _M0FPB18double__min__value && pivot <= _M0FPB18double__max__value)) {
        return false;
      }
      const inv = 1 / pivot;
      if (!(inv >= _M0FPB18double__min__value && inv <= _M0FPB18double__max__value)) {
        return false;
      }
      if (row >>> 0 < a.length) {
        a[row] = inv;
      } else {
        $oob();
      }
      let _tmp$2 = 1;
      while (true) {
        const j = _tmp$2;
        if (j < stop) {
          const _tmp$3 = row + j | 0;
          const v = _tmp$3 >>> 0 < a.length ? a[_tmp$3] : $oob();
          if (v !== 0) {
            const u = v * inv;
            const start = row + (Math.imul(j, stride - 1 | 0) | 0) | 0;
            let _tmp$4 = j;
            while (true) {
              const k = _tmp$4;
              if (k < stop) {
                const _index_6 = start + k | 0;
                const _tmp$5 = _index_6 >>> 0 < a.length ? a[_index_6] : $oob();
                const _tmp$6 = row + k | 0;
                if (_index_6 >>> 0 < a.length) {
                  a[_index_6] = _tmp$5 - u * (_tmp$6 >>> 0 < a.length ? a[_tmp$6] : $oob());
                } else {
                  $oob();
                }
                _tmp$4 = k + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            const _tmp$5 = row + j | 0;
            if (_tmp$5 >>> 0 < a.length) {
              a[_tmp$5] = u;
            } else {
              $oob();
            }
          }
          _tmp$2 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP35forma6topopt3fem9numbering(nx, ny, fixed) {
  const eq = $make_array_len_and_init(fixed.length, -1);
  let count = 0;
  const short = (nx < ny ? nx : ny) + 1 | 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < (fixed.length / 2 | 0)) {
      const node = nx <= ny ? i : (Math.imul(i % short | 0, nx + 1 | 0) | 0) + (i / short | 0) | 0;
      let _tmp$2 = Math.imul(2, node) | 0;
      while (true) {
        const k = _tmp$2;
        if (k <= ((Math.imul(2, node) | 0) + 1 | 0)) {
          if (!(k >>> 0 < fixed.length ? fixed[k] : $oob())) {
            if (k >>> 0 < eq.length) {
              eq[k] = count;
            } else {
              $oob();
            }
            count = count + 1 | 0;
          }
          _tmp$2 = k + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return { _0: eq, _1: count };
}
function _M0FP35forma6topopt3fem6factor(nx, ny, rho, fixed) {
  const _bind = _M0FP35forma6topopt3fem14validate__mesh(nx, ny, rho, fixed);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _reason = _Some;
    return new _M0DTPB6ResultGRP35forma6topopt3fem6FactorsE3Err(_reason);
  }
  const _bind$2 = _M0FP35forma6topopt3fem9numbering(nx, ny, fixed);
  const _eq = _bind$2._0;
  const _count = _bind$2._1;
  const _p = Math.imul(2, (nx < ny ? nx : ny) + 3 | 0) | 0;
  const stride = _count < _p ? _count : _p;
  const band = _M0FP35forma6topopt3fem8assemble(nx, rho, _eq, _count, stride);
  if (!_M0FP35forma6topopt3fem9decompose(band, _count, stride)) {
    return _M0FP35forma6topopt3fem6factorN6constrS670;
  }
  return new _M0DTPB6ResultGRP35forma6topopt3fem6FactorsE2Ok(new _M0TP35forma6topopt3fem6Factor(nx, _M0MPC15array10FixedArray4copyGdE(rho), _M0MPC15array10FixedArray4copyGbE(fixed), _eq, stride, band));
}
function _M0FP35forma6topopt3fem14validate__load(fixed, force) {
  if (force.length !== fixed.length) {
    return _M0FP35forma6topopt3fem14validate__loadN6constrS683;
  }
  let active = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < force.length) {
      const _p = i >>> 0 < force.length ? force[i] : $oob();
      if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
        return _M0FP35forma6topopt3fem14validate__loadN6constrS684;
      }
      if (!(i >>> 0 < fixed.length ? fixed[i] : $oob()) && (i >>> 0 < force.length ? force[i] : $oob()) !== 0) {
        active = true;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (!active) {
    return _M0FP35forma6topopt3fem14validate__loadN6constrS685;
  }
  return undefined;
}
function _M0FP35forma6topopt3fem7recover(nx, rho, fixed, force, u) {
  const residual_force = $make_array_len_and_init(u.length, 0);
  let work = 0;
  let peak = 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < u.length) {
      const _p = i >>> 0 < u.length ? u[i] : $oob();
      if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
        return _M0FP35forma6topopt3fem7recoverN6constrS691;
      }
      if ((i >>> 0 < fixed.length ? fixed[i] : $oob()) && (i >>> 0 < u.length ? u[i] : $oob()) !== 0) {
        return _M0FP35forma6topopt3fem7recoverN6constrS692;
      }
      if (!(i >>> 0 < fixed.length ? fixed[i] : $oob())) {
        peak = _M0MPC16double6Double3max(peak, Math.abs(i >>> 0 < force.length ? force[i] : $oob()));
      }
      work = work + (i >>> 0 < force.length ? force[i] : $oob()) * (i >>> 0 < u.length ? u[i] : $oob());
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const ce = $make_array_len_and_init(rho.length, 0);
  const stress = $make_array_len_and_init(rho.length, 0);
  let energy = 0;
  let _tmp$2 = 0;
  while (true) {
    const e = _tmp$2;
    if (e < rho.length) {
      const a = Math.imul(2, e + (e / nx | 0) | 0) | 0;
      const b = a + 2 | 0;
      const d = a + (Math.imul(2, nx + 1 | 0) | 0) | 0;
      const c = d + 2 | 0;
      const dx_top = (b >>> 0 < u.length ? u[b] : $oob()) - (a >>> 0 < u.length ? u[a] : $oob());
      const dx_bottom = (c >>> 0 < u.length ? u[c] : $oob()) - (d >>> 0 < u.length ? u[d] : $oob());
      const _tmp$3 = d + 1 | 0;
      const _tmp$4 = _tmp$3 >>> 0 < u.length ? u[_tmp$3] : $oob();
      const _tmp$5 = a + 1 | 0;
      const dy_left = _tmp$4 - (_tmp$5 >>> 0 < u.length ? u[_tmp$5] : $oob());
      const _tmp$6 = c + 1 | 0;
      const _tmp$7 = _tmp$6 >>> 0 < u.length ? u[_tmp$6] : $oob();
      const _tmp$8 = b + 1 | 0;
      const dy_right = _tmp$7 - (_tmp$8 >>> 0 < u.length ? u[_tmp$8] : $oob());
      const ex = 0.5 * (dx_top + dx_bottom);
      const ey = 0.5 * (dy_left + dy_right);
      const _tmp$9 = (d >>> 0 < u.length ? u[d] : $oob()) - (a >>> 0 < u.length ? u[a] : $oob()) + ((c >>> 0 < u.length ? u[c] : $oob()) - (b >>> 0 < u.length ? u[b] : $oob()));
      const _tmp$10 = b + 1 | 0;
      const _tmp$11 = _tmp$10 >>> 0 < u.length ? u[_tmp$10] : $oob();
      const _tmp$12 = a + 1 | 0;
      const _tmp$13 = _tmp$9 + (_tmp$11 - (_tmp$12 >>> 0 < u.length ? u[_tmp$12] : $oob()));
      const _tmp$14 = c + 1 | 0;
      const _tmp$15 = _tmp$14 >>> 0 < u.length ? u[_tmp$14] : $oob();
      const _tmp$16 = d + 1 | 0;
      const g = 0.5 * (_tmp$13 + (_tmp$15 - (_tmp$16 >>> 0 < u.length ? u[_tmp$16] : $oob())));
      const hx = dx_bottom - dx_top;
      const hy = dy_right - dy_left;
      const xx = ex + 0.3 * ey;
      const yy = ey + 0.3 * ex;
      const xy = 0.35 * g;
      const _p = e >>> 0 < rho.length ? rho[e] : $oob();
      const modulus = 1e-09 + 0.999999999 * _p * _p * _p;
      const k = modulus * 1.09890109890109877;
      if (e >>> 0 < ce.length) {
        ce[e] = 1.09890109890109877 * (xx * ex + yy * ey + xy * g + 0.1125 * (hx * hx + hy * hy));
      } else {
        $oob();
      }
      energy = energy + modulus * (e >>> 0 < ce.length ? ce[e] : $oob());
      if (e >>> 0 < stress.length) {
        stress[e] = k * Math.sqrt(xx * xx - xx * yy + yy * yy + 3 * xy * xy);
      } else {
        $oob();
      }
      let _tmp$17;
      const _p$2 = e >>> 0 < ce.length ? ce[e] : $oob();
      if (!(_p$2 >= _M0FPB18double__min__value && _p$2 <= _M0FPB18double__max__value)) {
        _tmp$17 = true;
      } else {
        const _p$3 = e >>> 0 < stress.length ? stress[e] : $oob();
        _tmp$17 = !(_p$3 >= _M0FPB18double__min__value && _p$3 <= _M0FPB18double__max__value);
      }
      if (_tmp$17) {
        return _M0FP35forma6topopt3fem7recoverN6constrS693;
      }
      const rx = 0.1125 * hx;
      const ry = 0.1125 * hy;
      const left_x = 0.5 * (xx + xy);
      const left_y = 0.5 * (xy + yy);
      const right_x = 0.5 * (xx - xy);
      const right_y = 0.5 * (xy - yy);
      if (a >>> 0 < residual_force.length) {
        residual_force[a] = (a >>> 0 < residual_force.length ? residual_force[a] : $oob()) + k * (rx - left_x);
      } else {
        $oob();
      }
      const _index_12 = a + 1 | 0;
      if (_index_12 >>> 0 < residual_force.length) {
        residual_force[_index_12] = (_index_12 >>> 0 < residual_force.length ? residual_force[_index_12] : $oob()) + k * (ry - left_y);
      } else {
        $oob();
      }
      if (b >>> 0 < residual_force.length) {
        residual_force[b] = (b >>> 0 < residual_force.length ? residual_force[b] : $oob()) + k * (right_x - rx);
      } else {
        $oob();
      }
      const _index_16 = b + 1 | 0;
      if (_index_16 >>> 0 < residual_force.length) {
        residual_force[_index_16] = (_index_16 >>> 0 < residual_force.length ? residual_force[_index_16] : $oob()) + k * (right_y - ry);
      } else {
        $oob();
      }
      if (c >>> 0 < residual_force.length) {
        residual_force[c] = (c >>> 0 < residual_force.length ? residual_force[c] : $oob()) + k * (rx + left_x);
      } else {
        $oob();
      }
      const _index_20 = c + 1 | 0;
      if (_index_20 >>> 0 < residual_force.length) {
        residual_force[_index_20] = (_index_20 >>> 0 < residual_force.length ? residual_force[_index_20] : $oob()) + k * (ry + left_y);
      } else {
        $oob();
      }
      if (d >>> 0 < residual_force.length) {
        residual_force[d] = (d >>> 0 < residual_force.length ? residual_force[d] : $oob()) - k * (right_x + rx);
      } else {
        $oob();
      }
      const _index_24 = d + 1 | 0;
      if (_index_24 >>> 0 < residual_force.length) {
        residual_force[_index_24] = (_index_24 >>> 0 < residual_force.length ? residual_force[_index_24] : $oob()) - k * (right_y + ry);
      } else {
        $oob();
      }
      _tmp$2 = e + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let f2 = 0;
  let r2 = 0;
  let _tmp$3 = 0;
  while (true) {
    const i = _tmp$3;
    if (i < u.length) {
      if (i >>> 0 < residual_force.length) {
        residual_force[i] = (i >>> 0 < residual_force.length ? residual_force[i] : $oob()) - (i >>> 0 < force.length ? force[i] : $oob());
      } else {
        $oob();
      }
      const _p = i >>> 0 < residual_force.length ? residual_force[i] : $oob();
      if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
        return _M0FP35forma6topopt3fem7recoverN6constrS694;
      }
      if (!(i >>> 0 < fixed.length ? fixed[i] : $oob())) {
        const fs = (i >>> 0 < force.length ? force[i] : $oob()) / peak;
        const rs = (i >>> 0 < residual_force.length ? residual_force[i] : $oob()) / peak;
        f2 = f2 + fs * fs;
        r2 = r2 + rs * rs;
      }
      _tmp$3 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const residual = Math.sqrt(r2 / f2);
  let _tmp$4;
  if (!(residual >= _M0FPB18double__min__value && residual <= _M0FPB18double__max__value)) {
    _tmp$4 = true;
  } else {
    let _tmp$5;
    const _p = work;
    if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
      _tmp$5 = true;
    } else {
      const _p$2 = energy;
      _tmp$5 = !(_p$2 >= _M0FPB18double__min__value && _p$2 <= _M0FPB18double__max__value);
    }
    _tmp$4 = _tmp$5;
  }
  if (_tmp$4) {
    return _M0FP35forma6topopt3fem7recoverN6constrS695;
  }
  return new _M0DTPB6ResultGRP35forma6topopt3fem8SolutionsE2Ok(new _M0TP35forma6topopt3fem8Solution(u, residual_force, ce, stress, work, energy, residual));
}
function _M0FP35forma6topopt3fem10substitute(a, stride, b) {
  const n = b.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const row = Math.imul(i, stride) | 0;
      const _p = n - i | 0;
      const stop = stride < _p ? stride : _p;
      const v = i >>> 0 < b.length ? b[i] : $oob();
      if (v !== 0) {
        let _tmp$2 = 1;
        while (true) {
          const j = _tmp$2;
          if (j < stop) {
            const _index_8 = i + j | 0;
            const _tmp$3 = _index_8 >>> 0 < b.length ? b[_index_8] : $oob();
            const _tmp$4 = row + j | 0;
            if (_index_8 >>> 0 < b.length) {
              b[_index_8] = _tmp$3 - (_tmp$4 >>> 0 < a.length ? a[_tmp$4] : $oob()) * v;
            } else {
              $oob();
            }
            _tmp$2 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = n - 1 | 0;
  while (true) {
    const i = _tmp$2;
    if (i >= 0) {
      const row = Math.imul(i, stride) | 0;
      const _p = n - i | 0;
      const stop = stride < _p ? stride : _p;
      let v = (i >>> 0 < b.length ? b[i] : $oob()) * (row >>> 0 < a.length ? a[row] : $oob());
      let _tmp$3 = 1;
      while (true) {
        const j = _tmp$3;
        if (j < stop) {
          const _tmp$4 = v;
          const _tmp$5 = row + j | 0;
          const _tmp$6 = _tmp$5 >>> 0 < a.length ? a[_tmp$5] : $oob();
          const _tmp$7 = i + j | 0;
          v = _tmp$4 - _tmp$6 * (_tmp$7 >>> 0 < b.length ? b[_tmp$7] : $oob());
          _tmp$3 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (i >>> 0 < b.length) {
        b[i] = v;
      } else {
        $oob();
      }
      _tmp$2 = i - 1 | 0;
      continue;
    } else {
      return;
    }
  }
}
function _M0MP35forma6topopt3fem6Factor5solve(self, force) {
  const _bind = _M0FP35forma6topopt3fem14validate__load(self.fixed, force);
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _reason = _Some;
    return new _M0DTPB6ResultGRP35forma6topopt3fem8SolutionsE3Err(_reason);
  }
  const reduced = $make_array_len_and_init(self.band.length / self.stride | 0, 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < self.eq.length) {
      const _tmp$2 = self.eq;
      if ((i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob()) >= 0) {
        const _tmp$3 = self.eq;
        const _tmp$4 = i >>> 0 < _tmp$3.length ? _tmp$3[i] : $oob();
        if (_tmp$4 >>> 0 < reduced.length) {
          reduced[_tmp$4] = i >>> 0 < force.length ? force[i] : $oob();
        } else {
          $oob();
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0FP35forma6topopt3fem10substitute(self.band, self.stride, reduced);
  const u = $make_array_len_and_init(self.eq.length, 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < self.eq.length) {
      const _tmp$3 = self.eq;
      if ((i >>> 0 < _tmp$3.length ? _tmp$3[i] : $oob()) >= 0) {
        const _tmp$4 = self.eq;
        const _tmp$5 = i >>> 0 < _tmp$4.length ? _tmp$4[i] : $oob();
        if (i >>> 0 < u.length) {
          u[i] = _tmp$5 >>> 0 < reduced.length ? reduced[_tmp$5] : $oob();
        } else {
          $oob();
        }
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const _bind$2 = _M0FP35forma6topopt3fem7recover(self.nx, self.rho, self.fixed, force, u);
  if (_bind$2.$tag === 1) {
    const _Ok = _bind$2;
    const _s = _Ok._0;
    if (_s.compliance <= 0 || _s.energy <= 0) {
      return _M0MP35forma6topopt3fem6Factor5solveN6constrS765;
    } else {
      return _bind$2;
    }
  } else {
    return _bind$2;
  }
}
function _M0FP25forma6topopt11valid__mesh(nx, ny) {
  return nx >= 2 && (ny >= 2 && (nx <= 240 && (ny <= 120 && ((Math.imul(nx, ny) | 0) <= 12000 && (nx <= 72 || ny <= 72)))));
}
function _M0FP25forma6topopt17connected_2einner(model, density) {
  const w = model.nx + 1 | 0;
  const n = Math.imul(w, model.ny + 1 | 0) | 0;
  const seen = $make_array_len_and_init(n, false);
  const todo = new _M0TPB5ArrayGiE([], 0);
  const _bind = model.loads;
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind$2) {
      const load = _bind$3[_];
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < n) {
          _L: {
            let _tmp$3;
            if (i >>> 0 < seen.length ? seen[i] : $oob()) {
              _tmp$3 = true;
            } else {
              let _tmp$4;
              const _tmp$5 = load.force;
              const _tmp$6 = Math.imul(2, i) | 0;
              if ((_tmp$6 >>> 0 < _tmp$5.length ? _tmp$5[_tmp$6] : $oob()) === 0) {
                const _tmp$7 = load.force;
                const _tmp$8 = (Math.imul(2, i) | 0) + 1 | 0;
                _tmp$4 = (_tmp$8 >>> 0 < _tmp$7.length ? _tmp$7[_tmp$8] : $oob()) === 0;
              } else {
                _tmp$4 = false;
              }
              _tmp$3 = _tmp$4;
            }
            if (_tmp$3) {
              break _L;
            }
            let anchor_x = -1;
            let anchor_y = -1;
            let rotation = false;
            let cursor = todo.len;
            _M0MPC15array5Array4pushGiE(todo, i);
            if (i >>> 0 < seen.length) {
              seen[i] = true;
            } else {
              $oob();
            }
            while (true) {
              if (cursor < todo.len) {
                const _bind$4 = cursor;
                if (_bind$4 < 0 || _bind$4 >= todo.len) {
                  $panic();
                }
                const v = todo.buf[_bind$4];
                cursor = cursor + 1 | 0;
                const vx = v % w | 0;
                const vy = v / w | 0;
                const _tmp$4 = model.fixed;
                const _tmp$5 = Math.imul(2, v) | 0;
                if (_tmp$5 >>> 0 < _tmp$4.length ? _tmp$4[_tmp$5] : $oob()) {
                  if (anchor_y >= 0 && anchor_y !== vy) {
                    rotation = true;
                  }
                  anchor_y = vy;
                }
                const _tmp$6 = model.fixed;
                const _tmp$7 = (Math.imul(2, v) | 0) + 1 | 0;
                if (_tmp$7 >>> 0 < _tmp$6.length ? _tmp$6[_tmp$7] : $oob()) {
                  if (anchor_x >= 0 && anchor_x !== vx) {
                    rotation = true;
                  }
                  anchor_x = vx;
                }
                let _tmp$8 = vy - 1 | 0;
                while (true) {
                  const y = _tmp$8;
                  if (y <= vy) {
                    let _tmp$9 = vx - 1 | 0;
                    while (true) {
                      const x = _tmp$9;
                      if (x <= vx) {
                        _L$2: {
                          if (x < 0 || (y < 0 || (x >= model.nx || y >= model.ny))) {
                            break _L$2;
                          }
                          const cell = (Math.imul(y, model.nx) | 0) + x | 0;
                          let _tmp$10;
                          const _tmp$11 = model.mask;
                          if ((cell >>> 0 < _tmp$11.length ? _tmp$11[cell] : $oob()) === 1) {
                            _tmp$10 = true;
                          } else {
                            _tmp$10 = density.length > 0 && (cell >>> 0 < density.length ? density[cell] : $oob()) <= 0.001;
                          }
                          if (_tmp$10) {
                            break _L$2;
                          }
                          let _tmp$12 = 0;
                          while (true) {
                            const dy = _tmp$12;
                            if (dy < 2) {
                              let _tmp$13 = 0;
                              while (true) {
                                const dx = _tmp$13;
                                if (dx < 2) {
                                  const j = ((Math.imul(y + dy | 0, w) | 0) + x | 0) + dx | 0;
                                  if (!(j >>> 0 < seen.length ? seen[j] : $oob())) {
                                    if (j >>> 0 < seen.length) {
                                      seen[j] = true;
                                    } else {
                                      $oob();
                                    }
                                    _M0MPC15array5Array4pushGiE(todo, j);
                                  }
                                  _tmp$13 = dx + 1 | 0;
                                  continue;
                                } else {
                                  break;
                                }
                              }
                              _tmp$12 = dy + 1 | 0;
                              continue;
                            } else {
                              break;
                            }
                          }
                          break _L$2;
                        }
                        _tmp$9 = x + 1 | 0;
                        continue;
                      } else {
                        break;
                      }
                    }
                    _tmp$8 = y + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                continue;
              } else {
                break;
              }
            }
            if (anchor_x < 0 || (anchor_y < 0 || !rotation)) {
              return false;
            }
            break _L;
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP25forma6topopt9connected(model, density$46$opt) {
  let density;
  if (density$46$opt === undefined) {
    density = [];
  } else {
    const _Some = density$46$opt;
    density = _Some;
  }
  return _M0FP25forma6topopt17connected_2einner(model, density);
}
function _M0FP25forma6topopt13start_2einner(p, reference) {
  if (!_M0FP25forma6topopt11valid__mesh(p.nx, p.ny) || p.mask.length !== (Math.imul(p.nx, p.ny) | 0)) {
    return _M0FP25forma6topopt13start_2einnerN6constrS823;
  }
  let _tmp;
  const _p = p.budget;
  if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
    _tmp = true;
  } else {
    _tmp = p.budget <= 0 || p.budget > 1;
  }
  if (_tmp) {
    return _M0FP25forma6topopt13start_2einnerN6constrS824;
  }
  const ndof = Math.imul(Math.imul(p.nx + 1 | 0, p.ny + 1 | 0) | 0, 2) | 0;
  if (p.fixed.length !== ndof || (p.loads.len === 0 || p.loads.len > 8)) {
    return _M0FP25forma6topopt13start_2einnerN6constrS825;
  }
  const loads = new _M0TPB5ArrayGRP25forma6topopt4LoadE([], 0);
  const _bind = p.loads;
  const _bind$2 = _bind.len;
  const _bind$3 = _bind.buf;
  let _tmp$2 = 0;
  while (true) {
    const _ = _tmp$2;
    if (_ < _bind$2) {
      const load = _bind$3[_];
      let _tmp$3;
      if (load.force.length !== ndof) {
        _tmp$3 = true;
      } else {
        let _tmp$4;
        const _p$2 = load.weight;
        if (!(_p$2 >= _M0FPB18double__min__value && _p$2 <= _M0FPB18double__max__value)) {
          _tmp$4 = true;
        } else {
          _tmp$4 = load.weight <= 0;
        }
        _tmp$3 = _tmp$4;
      }
      if (_tmp$3) {
        return _M0FP25forma6topopt13start_2einnerN6constrS826;
      }
      let free = false;
      const _bind$4 = load.force;
      const _bind$5 = _bind$4.length;
      let _tmp$4 = 0;
      while (true) {
        const i = _tmp$4;
        if (i < _bind$5) {
          const v = _bind$4[i];
          if (!(v >= _M0FPB18double__min__value && v <= _M0FPB18double__max__value)) {
            return _M0FP25forma6topopt13start_2einnerN6constrS827;
          }
          let _tmp$5;
          const _tmp$6 = p.fixed;
          if (!(i >>> 0 < _tmp$6.length ? _tmp$6[i] : $oob())) {
            _tmp$5 = v !== 0;
          } else {
            _tmp$5 = false;
          }
          if (_tmp$5) {
            free = true;
          }
          _tmp$4 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (!free) {
        return _M0FP25forma6topopt13start_2einnerN6constrS828;
      }
      const _bind$6 = load.weight;
      const _bind$7 = _M0MPC15array10FixedArray4copyGdE(load.force);
      _M0MPC15array5Array4pushGRP25forma6topopt4LoadE(loads, new _M0TP25forma6topopt4Load(_bind$7, _bind$6));
      _tmp$2 = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const problem = new _M0TP25forma6topopt7Problem(p.nx, p.ny, p.budget, p.radius, _M0MPC15array10FixedArray4copyGiE(p.mask), _M0MPC15array10FixedArray4copyGbE(p.fixed), loads);
  if (!_M0FP25forma6topopt9connected(problem, undefined)) {
    return _M0FP25forma6topopt13start_2einnerN6constrS829;
  }
  const _bind$4 = _M0FP35forma6topopt6design7prepare(p.nx, p.ny, p.radius, p.budget, problem.mask);
  let domain;
  if (_bind$4.$tag === 0) {
    const _Err = _bind$4;
    const _e = _Err._0;
    return new _M0DTPB6ResultGRP25forma6topopt7SessionsE3Err(_e);
  } else {
    const _Ok = _bind$4;
    domain = _Ok._0;
  }
  return new _M0DTPB6ResultGRP25forma6topopt7SessionsE2Ok(new _M0TP25forma6topopt7Session(problem, domain, reference, _M0MP35forma6topopt6design6Domain7initial(domain), 0, false));
}
function _M0FP25forma6topopt18check__equilibrium(s) {
  let _tmp;
  const _p = s.residual;
  if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
    _tmp = true;
  } else {
    _tmp = s.residual > 1e-08;
  }
  if (_tmp) {
    return _M0FP25forma6topopt18check__equilibriumN6constrS854;
  }
  let _tmp$2;
  const _p$2 = s.compliance;
  if (!(_p$2 >= _M0FPB18double__min__value && _p$2 <= _M0FPB18double__max__value)) {
    _tmp$2 = true;
  } else {
    let _tmp$3;
    if (s.compliance <= 0) {
      _tmp$3 = true;
    } else {
      let _tmp$4;
      const _p$3 = s.energy;
      if (!(_p$3 >= _M0FPB18double__min__value && _p$3 <= _M0FPB18double__max__value)) {
        _tmp$4 = true;
      } else {
        _tmp$4 = Math.abs(s.energy - s.compliance) > 1e-07 * s.compliance;
      }
      _tmp$3 = _tmp$4;
    }
    _tmp$2 = _tmp$3;
  }
  if (_tmp$2) {
    return _M0FP25forma6topopt18check__equilibriumN6constrS855;
  }
  return new _M0DTPB6ResultGusE2Ok(undefined);
}
function _M0MP25forma6topopt7Session4step(self) {
  if (self.done) {
    return _M0MP25forma6topopt7Session4stepN6constrS857;
  }
  const p = self.problem;
  const x = self.x;
  const rho = _M0MP35forma6topopt6design6Domain8physical(self.domain, x);
  const n = rho.length;
  let total = 0;
  const _bind = rho.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      const v = rho[i];
      let _tmp$2;
      if (!(v >= _M0FPB18double__min__value && v <= _M0FPB18double__max__value)) {
        _tmp$2 = true;
      } else {
        let _tmp$3;
        if (v < -1e-12) {
          _tmp$3 = true;
        } else {
          let _tmp$4;
          if (v > 1.000000000001) {
            _tmp$4 = true;
          } else {
            let _tmp$5;
            let _tmp$6;
            const _tmp$7 = p.mask;
            if ((i >>> 0 < _tmp$7.length ? _tmp$7[i] : $oob()) === 1) {
              _tmp$6 = v !== 0;
            } else {
              _tmp$6 = false;
            }
            if (_tmp$6) {
              _tmp$5 = true;
            } else {
              let _tmp$8;
              const _tmp$9 = p.mask;
              if ((i >>> 0 < _tmp$9.length ? _tmp$9[i] : $oob()) === 2) {
                _tmp$8 = v !== 1;
              } else {
                _tmp$8 = false;
              }
              _tmp$5 = _tmp$8;
            }
            _tmp$4 = _tmp$5;
          }
          _tmp$3 = _tmp$4;
        }
        _tmp$2 = _tmp$3;
      }
      if (_tmp$2) {
        return _M0MP25forma6topopt7Session4stepN6constrS858;
      }
      total = total + v;
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const volume = total / (n + 0);
  if (!self.reference && volume > p.budget + 1e-09) {
    return _M0MP25forma6topopt7Session4stepN6constrS859;
  }
  if (!_M0FP25forma6topopt17connected_2einner(p, rho)) {
    return _M0MP25forma6topopt7Session4stepN6constrS860;
  }
  const _bind$2 = _M0FP35forma6topopt3fem6factor(p.nx, p.ny, rho, p.fixed);
  let factor;
  if (_bind$2.$tag === 0) {
    const _Err = _bind$2;
    const _e = _Err._0;
    return new _M0DTPB6ResultGRP25forma6topopt5FramesE3Err(_e);
  } else {
    const _Ok = _bind$2;
    factor = _Ok._0;
  }
  let compliance = 0;
  let energy = 0;
  let residual = 0;
  let displacement = [];
  const other_displacements = new _M0TPB5ArrayGAdE([], 0);
  let reaction = [];
  const stress = $make_array_len_and_init(n, 0);
  const work = $make_array_len_and_init(n, 0);
  const drho = $make_array_len_and_init(n, 0);
  const cases = new _M0TPB5ArrayGdE([], 0);
  const _bind$3 = p.loads;
  const _bind$4 = _bind$3.len;
  const _bind$5 = _bind$3.buf;
  let _tmp$2 = 0;
  while (true) {
    const l = _tmp$2;
    if (l < _bind$4) {
      const load = _bind$5[l];
      const _bind$6 = _M0MP35forma6topopt3fem6Factor5solve(factor, load.force);
      let sol;
      if (_bind$6.$tag === 0) {
        const _Err = _bind$6;
        const _e = _Err._0;
        return new _M0DTPB6ResultGRP25forma6topopt5FramesE3Err(_e);
      } else {
        const _Ok = _bind$6;
        sol = _Ok._0;
      }
      const _bind$7 = _M0FP25forma6topopt18check__equilibrium(sol);
      if (_bind$7.$tag === 0) {
        const _Err = _bind$7;
        const _e = _Err._0;
        return new _M0DTPB6ResultGRP25forma6topopt5FramesE3Err(_e);
      }
      if (l === 0) {
        displacement = sol.displacement;
        reaction = sol.reaction;
      } else {
        _M0MPC15array5Array4pushGRP25forma6topopt4LoadE(other_displacements, sol.displacement);
      }
      if (sol.residual > residual) {
        residual = sol.residual;
      }
      _M0MPC15array5Array4pushGdE(cases, sol.compliance);
      compliance = compliance + load.weight * sol.compliance;
      energy = energy + load.weight * sol.energy;
      let _tmp$3 = 0;
      while (true) {
        const i = _tmp$3;
        if (i < n) {
          const r = i >>> 0 < rho.length ? rho[i] : $oob();
          const _tmp$4 = load.weight;
          const _tmp$5 = sol.ce;
          const ce = _tmp$4 * (i >>> 0 < _tmp$5.length ? _tmp$5[i] : $oob());
          let _tmp$6;
          if (!(ce >= _M0FPB18double__min__value && ce <= _M0FPB18double__max__value)) {
            _tmp$6 = true;
          } else {
            const _tmp$7 = sol.stress;
            const _p = i >>> 0 < _tmp$7.length ? _tmp$7[i] : $oob();
            _tmp$6 = !(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value);
          }
          if (_tmp$6) {
            return _M0MP25forma6topopt7Session4stepN6constrS861;
          }
          const positive = ce < 0 ? 0 : ce;
          if (i >>> 0 < work.length) {
            work[i] = (i >>> 0 < work.length ? work[i] : $oob()) + positive * (1e-09 + 0.999999999 * r * r * r);
          } else {
            $oob();
          }
          if (i >>> 0 < drho.length) {
            drho[i] = (i >>> 0 < drho.length ? drho[i] : $oob()) - 2.999999997 * r * r * positive;
          } else {
            $oob();
          }
          const _tmp$7 = sol.stress;
          if ((i >>> 0 < _tmp$7.length ? _tmp$7[i] : $oob()) > (i >>> 0 < stress.length ? stress[i] : $oob())) {
            const _tmp$8 = sol.stress;
            if (i >>> 0 < stress.length) {
              stress[i] = i >>> 0 < _tmp$8.length ? _tmp$8[i] : $oob();
            } else {
              $oob();
            }
          }
          _tmp$3 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp$2 = l + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$3;
  const _p = compliance;
  if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
    _tmp$3 = true;
  } else {
    const _p$2 = energy;
    _tmp$3 = !(_p$2 >= _M0FPB18double__min__value && _p$2 <= _M0FPB18double__max__value);
  }
  if (_tmp$3) {
    return _M0MP25forma6topopt7Session4stepN6constrS862;
  }
  const gradient = _M0MP35forma6topopt6design6Domain7adjoint(self.domain, drho);
  const _bind$6 = _M0MP35forma6topopt6design6Domain7propose(self.domain, x, gradient, self.reference);
  let proposal;
  if (_bind$6.$tag === 0) {
    const _Err = _bind$6;
    const _e = _Err._0;
    return new _M0DTPB6ResultGRP25forma6topopt5FramesE3Err(_e);
  } else {
    const _Ok = _bind$6;
    proposal = _Ok._0;
  }
  const _bind$7 = p.nx;
  const _bind$8 = p.ny;
  const _bind$9 = self.count + 1 | 0;
  const _bind$10 = self.domain.capacity;
  const _bind$11 = self.domain.minimum;
  const _bind$12 = compliance;
  const _bind$13 = energy;
  const _bind$14 = residual;
  const _bind$15 = proposal.change;
  const _bind$16 = displacement;
  const _bind$17 = reaction;
  const _bind$18 = proposal.change <= 0.01;
  const frame = new _M0TP25forma6topopt5Frame(_bind$7, _bind$8, _bind$9, volume, _bind$10, _bind$11, _bind$12, _bind$13, _bind$14, _bind$15, rho, x, gradient, work, _bind$16, other_displacements, _bind$17, stress, cases, _bind$18);
  self.x = proposal.x;
  self.count = self.count + 1 | 0;
  self.done = _bind$18;
  return new _M0DTPB6ResultGRP25forma6topopt5FramesE2Ok(frame);
}
function _M0FP35forma6topopt7contour11trace__gridN6borderS929(_env, a, b, crossing) {
  const next = _env._1;
  const v = _env._0;
  if ((a >>> 0 < v.length ? v[a] : $oob()) >= 0) {
    const _tmp = Math.imul(3, a) | 0;
    if (_tmp >>> 0 < next.length) {
      next[_tmp] = (b >>> 0 < v.length ? v[b] : $oob()) >= 0 ? Math.imul(3, b) | 0 : crossing;
    } else {
      $oob();
    }
    return;
  } else {
    if ((b >>> 0 < v.length ? v[b] : $oob()) >= 0) {
      if (crossing >>> 0 < next.length) {
        next[crossing] = Math.imul(3, b) | 0;
      } else {
        $oob();
      }
      return;
    } else {
      return;
    }
  }
}
function _M0FP35forma6topopt7contour11trace__grid(w, h, v) {
  const next = $make_array_len_and_init(Math.imul(Math.imul(3, w) | 0, h) | 0, -1);
  const _env = { _0: v, _1: next };
  const _bind = h - 1 | 0;
  let _tmp = 0;
  while (true) {
    const j = _tmp;
    if (j < _bind) {
      const _bind$2 = w - 1 | 0;
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < _bind$2) {
          const a = (Math.imul(j, w) | 0) + i | 0;
          const b = a + 1 | 0;
          const c = b + w | 0;
          const d = a + w | 0;
          const top = (Math.imul(3, a) | 0) + 1 | 0;
          const right = (Math.imul(3, b) | 0) + 2 | 0;
          const bottom = (Math.imul(3, d) | 0) + 1 | 0;
          const left = (Math.imul(3, a) | 0) + 2 | 0;
          if (j === 0) {
            _M0FP35forma6topopt7contour11trace__gridN6borderS929(_env, a, b, top);
          }
          if (i === (w - 2 | 0)) {
            _M0FP35forma6topopt7contour11trace__gridN6borderS929(_env, b, c, right);
          }
          if (j === (h - 2 | 0)) {
            _M0FP35forma6topopt7contour11trace__gridN6borderS929(_env, c, d, bottom);
          }
          if (i === 0) {
            _M0FP35forma6topopt7contour11trace__gridN6borderS929(_env, d, a, left);
          }
          const bits = ((((a >>> 0 < v.length ? v[a] : $oob()) >= 0 ? 1 : 0) + ((b >>> 0 < v.length ? v[b] : $oob()) >= 0 ? 2 : 0) | 0) + ((c >>> 0 < v.length ? v[c] : $oob()) >= 0 ? 4 : 0) | 0) + ((d >>> 0 < v.length ? v[d] : $oob()) >= 0 ? 8 : 0) | 0;
          switch (bits) {
            case 1: {
              if (top >>> 0 < next.length) {
                next[top] = left;
              } else {
                $oob();
              }
              break;
            }
            case 2: {
              if (right >>> 0 < next.length) {
                next[right] = top;
              } else {
                $oob();
              }
              break;
            }
            case 3: {
              if (right >>> 0 < next.length) {
                next[right] = left;
              } else {
                $oob();
              }
              break;
            }
            case 4: {
              if (bottom >>> 0 < next.length) {
                next[bottom] = right;
              } else {
                $oob();
              }
              break;
            }
            case 5: {
              if ((a >>> 0 < v.length ? v[a] : $oob()) * (c >>> 0 < v.length ? v[c] : $oob()) > (b >>> 0 < v.length ? v[b] : $oob()) * (d >>> 0 < v.length ? v[d] : $oob())) {
                if (top >>> 0 < next.length) {
                  next[top] = right;
                } else {
                  $oob();
                }
                if (bottom >>> 0 < next.length) {
                  next[bottom] = left;
                } else {
                  $oob();
                }
              } else {
                if (top >>> 0 < next.length) {
                  next[top] = left;
                } else {
                  $oob();
                }
                if (bottom >>> 0 < next.length) {
                  next[bottom] = right;
                } else {
                  $oob();
                }
              }
              break;
            }
            case 6: {
              if (bottom >>> 0 < next.length) {
                next[bottom] = top;
              } else {
                $oob();
              }
              break;
            }
            case 7: {
              if (bottom >>> 0 < next.length) {
                next[bottom] = left;
              } else {
                $oob();
              }
              break;
            }
            case 8: {
              if (left >>> 0 < next.length) {
                next[left] = bottom;
              } else {
                $oob();
              }
              break;
            }
            case 9: {
              if (top >>> 0 < next.length) {
                next[top] = bottom;
              } else {
                $oob();
              }
              break;
            }
            case 10: {
              if ((b >>> 0 < v.length ? v[b] : $oob()) * (d >>> 0 < v.length ? v[d] : $oob()) > (a >>> 0 < v.length ? v[a] : $oob()) * (c >>> 0 < v.length ? v[c] : $oob())) {
                if (right >>> 0 < next.length) {
                  next[right] = bottom;
                } else {
                  $oob();
                }
                if (left >>> 0 < next.length) {
                  next[left] = top;
                } else {
                  $oob();
                }
              } else {
                if (right >>> 0 < next.length) {
                  next[right] = top;
                } else {
                  $oob();
                }
                if (left >>> 0 < next.length) {
                  next[left] = bottom;
                } else {
                  $oob();
                }
              }
              break;
            }
            case 11: {
              if (right >>> 0 < next.length) {
                next[right] = bottom;
              } else {
                $oob();
              }
              break;
            }
            case 12: {
              if (left >>> 0 < next.length) {
                next[left] = right;
              } else {
                $oob();
              }
              break;
            }
            case 13: {
              if (top >>> 0 < next.length) {
                next[top] = right;
              } else {
                $oob();
              }
              break;
            }
            case 14: {
              if (left >>> 0 < next.length) {
                next[left] = top;
              } else {
                $oob();
              }
              break;
            }
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _tmp = j + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return next;
}
function _M0FP35forma6topopt7contour10coordinate(i, n) {
  return i === 0 ? 0 : i === (n - 1 | 0) ? (n - 2 | 0) + 0 : i + 0 - 0.5;
}
function _M0FP35forma6topopt7contour6vertex(id, w, h, v) {
  const a = id / 3 | 0;
  const i = a % w | 0;
  const j = a / w | 0;
  let x = _M0FP35forma6topopt7contour10coordinate(i, w);
  let y = _M0FP35forma6topopt7contour10coordinate(j, h);
  if ((id % 3 | 0) === 1) {
    const _tmp = x;
    const _tmp$2 = _M0FP35forma6topopt7contour10coordinate(i + 1 | 0, w) - x;
    const _tmp$3 = a >>> 0 < v.length ? v[a] : $oob();
    const _tmp$4 = a >>> 0 < v.length ? v[a] : $oob();
    const _tmp$5 = a + 1 | 0;
    x = _tmp + _tmp$2 * (_tmp$3 / (_tmp$4 - (_tmp$5 >>> 0 < v.length ? v[_tmp$5] : $oob())));
  } else {
    if ((id % 3 | 0) === 2) {
      const _tmp = y;
      const _tmp$2 = _M0FP35forma6topopt7contour10coordinate(j + 1 | 0, h) - y;
      const _tmp$3 = a >>> 0 < v.length ? v[a] : $oob();
      const _tmp$4 = a >>> 0 < v.length ? v[a] : $oob();
      const _tmp$5 = a + w | 0;
      y = _tmp + _tmp$2 * (_tmp$3 / (_tmp$4 - (_tmp$5 >>> 0 < v.length ? v[_tmp$5] : $oob())));
    }
  }
  return new _M0TP35forma6topopt7contour5Point(_M0MPC16double6Double7to__int(x * 100000 + 0.5), _M0MPC16double6Double7to__int(y * 100000 + 0.5));
}
function _M0FP35forma6topopt7contour5cross(a, b, c) {
  return ((b.x - a.x | 0) + 0) * ((c.y - a.y | 0) + 0) - ((b.y - a.y | 0) + 0) * ((c.x - a.x | 0) + 0);
}
function _M0FP35forma6topopt7contour11write__ring(path, points) {
  let n = points.len;
  if (n < 3) {
    return undefined;
  }
  const _bind = n - 1 | 0;
  if (_bind < 0 || _bind >= points.len) {
    $panic();
  }
  const _p = points.buf[_bind];
  if (0 >= points.len) {
    $panic();
  }
  const _p$2 = points.buf[0];
  if (_p.x === _p$2.x && _p.y === _p$2.y) {
    n = n - 1 | 0;
  }
  let area = 0;
  const _bind$2 = n;
  let _tmp = 2;
  while (true) {
    const i = _tmp;
    if (i < _bind$2) {
      const _tmp$2 = area;
      if (0 >= points.len) {
        $panic();
      }
      const _tmp$3 = points.buf[0];
      const _bind$3 = i - 1 | 0;
      if (_bind$3 < 0 || _bind$3 >= points.len) {
        $panic();
      }
      const _tmp$4 = points.buf[_bind$3];
      if (i < 0 || i >= points.len) {
        $panic();
      }
      area = _tmp$2 + _M0FP35forma6topopt7contour5cross(_tmp$3, _tmp$4, points.buf[i]);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (area === 0) {
    return undefined;
  }
  let first = true;
  const _bind$3 = n;
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < _bind$3) {
      _L: {
        if (i < 0 || i >= points.len) {
          $panic();
        }
        const p = points.buf[i];
        const _bind$4 = ((i + n | 0) - 1 | 0) % n | 0;
        if (_bind$4 < 0 || _bind$4 >= points.len) {
          $panic();
        }
        const _tmp$3 = points.buf[_bind$4];
        const _bind$5 = (i + 1 | 0) % n | 0;
        if (_bind$5 < 0 || _bind$5 >= points.len) {
          $panic();
        }
        if (_M0FP35forma6topopt7contour5cross(_tmp$3, p, points.buf[_bind$5]) === 0) {
          break _L;
        }
        _M0IPB13StringBuilderPB6Logger11write__char(path, first ? 77 : 76);
        _M0MPB13StringBuilder13write__objectGdE(path, (p.x + 0) / 100000);
        _M0IPB13StringBuilderPB6Logger11write__char(path, 32);
        _M0MPB13StringBuilder13write__objectGdE(path, (p.y + 0) / 100000);
        first = false;
        break _L;
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  _M0IPB13StringBuilderPB6Logger11write__char(path, 90);
}
function _M0FP35forma6topopt7contour3svg(nx, ny, density, threshold) {
  if (nx < 1 || (ny < 1 || (nx > (12000 / ny | 0) || (Math.imul(nx, ny) | 0) !== density.length))) {
    return _M0FP35forma6topopt7contour3svgN6constrS987;
  }
  if (!(threshold >= _M0FPB18double__min__value && threshold <= _M0FPB18double__max__value) || (threshold < 0 || threshold > 1)) {
    return _M0FP35forma6topopt7contour3svgN6constrS988;
  }
  const _bind = density.length;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const v = density[_];
      if (!(v >= _M0FPB18double__min__value && v <= _M0FPB18double__max__value) || (v < 0 || v > 1)) {
        return _M0FP35forma6topopt7contour3svgN6constrS989;
      }
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const w = nx + 2 | 0;
  const h = ny + 2 | 0;
  const values = _M0MPC15array10FixedArray5makeiGdE(Math.imul(w, h) | 0, (i) => {
    const _p = (i % w | 0) - 1 | 0;
    const _p$2 = _p > 0 ? _p : 0;
    const _p$3 = nx - 1 | 0;
    const x = _p$2 < _p$3 ? _p$2 : _p$3;
    const _p$4 = (i / w | 0) - 1 | 0;
    const _p$5 = _p$4 > 0 ? _p$4 : 0;
    const _p$6 = ny - 1 | 0;
    const y = _p$5 < _p$6 ? _p$5 : _p$6;
    const _tmp$2 = (Math.imul(y, nx) | 0) + x | 0;
    return (_tmp$2 >>> 0 < density.length ? density[_tmp$2] : $oob()) - threshold;
  });
  const next = _M0FP35forma6topopt7contour11trace__grid(w, h, values);
  const path = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _bind$2 = next.length;
  let _tmp$2 = 0;
  while (true) {
    const start = _tmp$2;
    if (start < _bind$2) {
      _L: {
        if ((start >>> 0 < next.length ? next[start] : $oob()) < 0) {
          break _L;
        }
        const ring = new _M0TPB5ArrayGRP35forma6topopt7contour5PointE([], 0);
        let i = start;
        while (true) {
          const p = _M0FP35forma6topopt7contour6vertex(i, w, h, values);
          if (_M0IP016_24default__implPB2Eq10not__equalGORP35forma6topopt7contour5PointE(_M0MPC15array5Array4lastGRP25forma6topopt4LoadE(ring), p)) {
            _M0MPC15array5Array4pushGRP25forma6topopt4LoadE(ring, p);
          }
          const _tmp$3 = i;
          const j = _tmp$3 >>> 0 < next.length ? next[_tmp$3] : $oob();
          const _tmp$4 = i;
          if (_tmp$4 >>> 0 < next.length) {
            next[_tmp$4] = -1;
          } else {
            $oob();
          }
          if (j === start) {
            break;
          }
          if (j < 0 || (j >>> 0 < next.length ? next[j] : $oob()) < 0) {
            return _M0FP35forma6topopt7contour3svgN6constrS990;
          }
          i = j;
          continue;
        }
        _M0FP35forma6topopt7contour11write__ring(path, ring);
        break _L;
      }
      _tmp$2 = start + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
  const _p = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 ";
  _string_builder.val = `${_string_builder.val}${_p}`;
  _M0MPB13StringBuilder13write__objectGiE(_string_builder, nx);
  const _p$2 = " ";
  _string_builder.val = `${_string_builder.val}${_p$2}`;
  _M0MPB13StringBuilder13write__objectGiE(_string_builder, ny);
  const _p$3 = "\">";
  _string_builder.val = `${_string_builder.val}${_p$3}`;
  const _p$4 = _string_builder.val;
  out.val = `${out.val}${_p$4}`;
  if (!(path.val === "")) {
    const _p$5 = "<path fill=\"#073c45\" fill-rule=\"evenodd\" d=\"";
    out.val = `${out.val}${_p$5}`;
    const _p$6 = path.val;
    out.val = `${out.val}${_p$6}`;
    const _p$7 = "\"/>";
    out.val = `${out.val}${_p$7}`;
  }
  const _p$5 = "</svg>";
  out.val = `${out.val}${_p$5}`;
  return new _M0DTPB6ResultGssE2Ok(out.val);
}
function _M0FP45forma6topopt3cmd6worker14begin__outline(nx, ny) {
  _M0FP45forma6topopt3cmd6worker7outline.data = "";
  _M0FP45forma6topopt3cmd6worker7outline.values = [];
  if (!_M0FP25forma6topopt11valid__mesh(nx, ny)) {
    return -1;
  }
  _M0FP45forma6topopt3cmd6worker7outline.nx = nx;
  _M0FP45forma6topopt3cmd6worker7outline.ny = ny;
  _M0FP45forma6topopt3cmd6worker7outline.values = $make_array_len_and_init(Math.imul(nx, ny) | 0, -1);
  return 0;
}
function _M0FP45forma6topopt3cmd6worker12set__density(i, v) {
  if (i < 0 || (i >= _M0FP45forma6topopt3cmd6worker7outline.values.length || (!(v >= _M0FPB18double__min__value && v <= _M0FPB18double__max__value) || (v < 0 || v > 1)))) {
    return -1;
  }
  const _tmp = _M0FP45forma6topopt3cmd6worker7outline.values;
  if (i >>> 0 < _tmp.length) {
    _tmp[i] = v;
  } else {
    $oob();
  }
  return 0;
}
function _M0FP45forma6topopt3cmd6worker16extract__outline(threshold) {
  _M0FP45forma6topopt3cmd6worker7outline.data = "";
  const _bind = _M0FP35forma6topopt7contour3svg(_M0FP45forma6topopt3cmd6worker7outline.nx, _M0FP45forma6topopt3cmd6worker7outline.ny, _M0FP45forma6topopt3cmd6worker7outline.values, threshold);
  if (_bind.$tag === 0) {
    return -1;
  } else {
    const _Ok = _bind;
    const _svg = _Ok._0;
    _M0FP45forma6topopt3cmd6worker7outline.data = _svg;
    return _svg.length;
  }
}
function _M0FP45forma6topopt3cmd6worker13outline__unit(i) {
  if (i < 0 || i >= _M0FP45forma6topopt3cmd6worker7outline.data.length) {
    return -1;
  } else {
    const _tmp = _M0FP45forma6topopt3cmd6worker7outline.data;
    return i >>> 0 < _tmp.length ? _tmp.charCodeAt(i) : $oob();
  }
}
function _M0FP45forma6topopt3cmd6worker13init__problem(nx, ny, budget, radius) {
  _M0FP45forma6topopt3cmd6worker5state.problem = undefined;
  _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
  _M0FP45forma6topopt3cmd6worker5state.session = undefined;
  _M0FP45forma6topopt3cmd6worker5state.error = "";
  if (!_M0FP25forma6topopt11valid__mesh(nx, ny)) {
    const _p = "invalid mesh";
    _M0FP45forma6topopt3cmd6worker5state.error = _p;
    _M0FP45forma6topopt3cmd6worker5state.session = undefined;
    _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
    return -1;
  }
  _M0FP45forma6topopt3cmd6worker5state.problem = new _M0TP25forma6topopt7Problem(nx, ny, budget, radius, $make_array_len_and_init(Math.imul(nx, ny) | 0, 0), $make_array_len_and_init(Math.imul(Math.imul(2, nx + 1 | 0) | 0, ny + 1 | 0) | 0, false), new _M0TPB5ArrayGRP25forma6topopt4LoadE([], 0));
  return 0;
}
function _M0FP45forma6topopt3cmd6worker9set__mask(i, m) {
  const _bind = _M0FP45forma6topopt3cmd6worker5state.problem;
  if (_bind === undefined) {
    const _p = "missing input";
    _M0FP45forma6topopt3cmd6worker5state.error = _p;
    _M0FP45forma6topopt3cmd6worker5state.session = undefined;
    _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
    return -1;
  } else {
    const _Some = _bind;
    const _p = _Some;
    if (i < 0 || (i >= _p.mask.length || (m < 0 || m > 2))) {
      const _p$2 = "invalid mask";
      _M0FP45forma6topopt3cmd6worker5state.error = _p$2;
      _M0FP45forma6topopt3cmd6worker5state.session = undefined;
      _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
      return -1;
    }
    const _tmp = _p.mask;
    if (i >>> 0 < _tmp.length) {
      _tmp[i] = m;
    } else {
      $oob();
    }
    return 0;
  }
}
function _M0FP45forma6topopt3cmd6worker3fix(i) {
  const _bind = _M0FP45forma6topopt3cmd6worker5state.problem;
  if (_bind === undefined) {
    const _p = "missing input";
    _M0FP45forma6topopt3cmd6worker5state.error = _p;
    _M0FP45forma6topopt3cmd6worker5state.session = undefined;
    _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
    return -1;
  } else {
    const _Some = _bind;
    const _p = _Some;
    if (i < 0 || i >= _p.fixed.length) {
      const _p$2 = "invalid support";
      _M0FP45forma6topopt3cmd6worker5state.error = _p$2;
      _M0FP45forma6topopt3cmd6worker5state.session = undefined;
      _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
      return -1;
    }
    const _tmp = _p.fixed;
    if (i >>> 0 < _tmp.length) {
      _tmp[i] = true;
    } else {
      $oob();
    }
    return 0;
  }
}
function _M0FP45forma6topopt3cmd6worker9add__case(weight) {
  const _bind = _M0FP45forma6topopt3cmd6worker5state.problem;
  if (_bind === undefined) {
    const _p = "missing input";
    _M0FP45forma6topopt3cmd6worker5state.error = _p;
    _M0FP45forma6topopt3cmd6worker5state.session = undefined;
    _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
    return -1;
  } else {
    const _Some = _bind;
    const _p = _Some;
    if (_p.loads.len >= 8) {
      const _p$2 = "too many loads";
      _M0FP45forma6topopt3cmd6worker5state.error = _p$2;
      _M0FP45forma6topopt3cmd6worker5state.session = undefined;
      _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
      return -1;
    }
    const _tmp = _p.loads;
    const _bind$2 = $make_array_len_and_init(_p.fixed.length, 0);
    _M0MPC15array5Array4pushGRP25forma6topopt4LoadE(_tmp, new _M0TP25forma6topopt4Load(_bind$2, weight));
    return 0;
  }
}
function _M0FP45forma6topopt3cmd6worker5force(i, value) {
  const _bind = _M0FP45forma6topopt3cmd6worker5state.problem;
  if (_bind === undefined) {
    const _p = "missing input";
    _M0FP45forma6topopt3cmd6worker5state.error = _p;
    _M0FP45forma6topopt3cmd6worker5state.session = undefined;
    _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
    return -1;
  } else {
    const _Some = _bind;
    const _p = _Some;
    const _bind$2 = _M0MPC15array5Array4lastGRP25forma6topopt4LoadE(_p.loads);
    if (_bind$2 === undefined) {
      const _p$2 = "no load case";
      _M0FP45forma6topopt3cmd6worker5state.error = _p$2;
      _M0FP45forma6topopt3cmd6worker5state.session = undefined;
      _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
      return -1;
    } else {
      const _Some$2 = _bind$2;
      const _load = _Some$2;
      if (i < 0 || i >= _load.force.length) {
        const _p$2 = "invalid force index";
        _M0FP45forma6topopt3cmd6worker5state.error = _p$2;
        _M0FP45forma6topopt3cmd6worker5state.session = undefined;
        _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
        return -1;
      }
      const _tmp = _load.force;
      if (i >>> 0 < _tmp.length) {
        _tmp[i] = value;
      } else {
        $oob();
      }
      return 0;
    }
  }
}
function _M0FP45forma6topopt3cmd6worker7prepare(mode) {
  const _bind = _M0FP45forma6topopt3cmd6worker5state.problem;
  if (_bind === undefined) {
    const _p = "missing input";
    _M0FP45forma6topopt3cmd6worker5state.error = _p;
    _M0FP45forma6topopt3cmd6worker5state.session = undefined;
    _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
    return -1;
  } else {
    const _Some = _bind;
    const _p = _Some;
    const _bind$2 = _M0FP25forma6topopt13start_2einner(_p, mode === 1);
    if (_bind$2.$tag === 0) {
      const _Err = _bind$2;
      const _e = _Err._0;
      _M0FP45forma6topopt3cmd6worker5state.error = _e;
      _M0FP45forma6topopt3cmd6worker5state.session = undefined;
      _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
      return -1;
    } else {
      const _Ok = _bind$2;
      const _session = _Ok._0;
      _M0FP45forma6topopt3cmd6worker5state.problem = undefined;
      _M0FP45forma6topopt3cmd6worker5state.session = _session;
      return 0;
    }
  }
}
function _M0FP45forma6topopt3cmd6worker4step() {
  const _bind = _M0FP45forma6topopt3cmd6worker5state.session;
  if (_bind === undefined) {
    const _p = "missing session";
    _M0FP45forma6topopt3cmd6worker5state.error = _p;
    _M0FP45forma6topopt3cmd6worker5state.session = undefined;
    _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
    return -1;
  } else {
    const _Some = _bind;
    const _s = _Some;
    const _bind$2 = _M0MP25forma6topopt7Session4step(_s);
    if (_bind$2.$tag === 0) {
      const _Err = _bind$2;
      const _e = _Err._0;
      _M0FP45forma6topopt3cmd6worker5state.error = _e;
      _M0FP45forma6topopt3cmd6worker5state.session = undefined;
      _M0FP45forma6topopt3cmd6worker5state.frame = undefined;
      return -1;
    } else {
      const _Ok = _bind$2;
      const _frame = _Ok._0;
      _M0FP45forma6topopt3cmd6worker5state.frame = _frame;
      return _frame.converged ? 1 : 0;
    }
  }
}
function _M0FP45forma6topopt3cmd6worker11error__unit(i) {
  if (i < 0 || i >= _M0FP45forma6topopt3cmd6worker5state.error.length) {
    return -1;
  } else {
    const _tmp = _M0FP45forma6topopt3cmd6worker5state.error;
    return i >>> 0 < _tmp.length ? _tmp.charCodeAt(i) : $oob();
  }
}
function _M0FP45forma6topopt3cmd6worker11read__value(field, i) {
  const _bind = _M0FP45forma6topopt3cmd6worker5state.frame;
  if (_bind === undefined) {
    return -1;
  } else {
    const _Some = _bind;
    const _f = _Some;
    if (i < 0) {
      return -1;
    }
    switch (field) {
      case 0: {
        switch (i) {
          case 0: {
            return _f.iteration + 0;
          }
          case 1: {
            return _f.volume;
          }
          case 2: {
            return _f.compliance;
          }
          case 3: {
            return _f.energy;
          }
          case 4: {
            return _f.residual;
          }
          case 5: {
            return _f.change;
          }
          case 6: {
            return _f.capacity;
          }
          case 7: {
            return _f.minimum;
          }
          default: {
            return -1;
          }
        }
      }
      case 1: {
        if (i < _f.density.length) {
          const _tmp = _f.density;
          return i >>> 0 < _tmp.length ? _tmp[i] : $oob();
        } else {
          return -1;
        }
      }
      case 2: {
        if (i < _f.stress.length) {
          const _tmp = _f.stress;
          return i >>> 0 < _tmp.length ? _tmp[i] : $oob();
        } else {
          return -1;
        }
      }
      case 3: {
        if (i < _f.work.length) {
          const _tmp = _f.work;
          return i >>> 0 < _tmp.length ? _tmp[i] : $oob();
        } else {
          return -1;
        }
      }
      case 4: {
        if (i < _f.displacement.length) {
          const _tmp = _f.displacement;
          return i >>> 0 < _tmp.length ? _tmp[i] : $oob();
        } else {
          return -1;
        }
      }
      case 5: {
        if (i < _f.reaction.length) {
          const _tmp = _f.reaction;
          return i >>> 0 < _tmp.length ? _tmp[i] : $oob();
        } else {
          return -1;
        }
      }
      case 6: {
        if (i < _f.gradient.length) {
          const _tmp = _f.gradient;
          return i >>> 0 < _tmp.length ? _tmp[i] : $oob();
        } else {
          return -1;
        }
      }
      case 7: {
        if (i < _f.design.length) {
          const _tmp = _f.design;
          return i >>> 0 < _tmp.length ? _tmp[i] : $oob();
        } else {
          return -1;
        }
      }
      case 8: {
        if (i < _f.case_compliance.len) {
          const _bind$2 = _f.case_compliance;
          if (i < 0 || i >= _bind$2.len) {
            $panic();
          }
          return _bind$2.buf[i];
        } else {
          return -1;
        }
      }
      case 9: {
        const n = _f.displacement.length;
        if ((i / n | 0) >= _f.other_displacements.len) {
          return -1;
        }
        const _bind$2 = _f.other_displacements;
        const _bind$3 = i / n | 0;
        if (_bind$3 < 0 || _bind$3 >= _bind$2.len) {
          $panic();
        }
        const _tmp = _bind$2.buf[_bind$3];
        const _tmp$2 = i % n | 0;
        return _tmp$2 >>> 0 < _tmp.length ? _tmp[_tmp$2] : $oob();
      }
      default: {
        return -1;
      }
    }
  }
}
export { _M0FP45forma6topopt3cmd6worker14begin__outline as beginOutline, _M0FP45forma6topopt3cmd6worker12set__density as setDensity, _M0FP45forma6topopt3cmd6worker16extract__outline as extractOutline, _M0FP45forma6topopt3cmd6worker13outline__unit as outlineUnit, _M0FP45forma6topopt3cmd6worker13init__problem as init, _M0FP45forma6topopt3cmd6worker9set__mask as mask, _M0FP45forma6topopt3cmd6worker3fix as fix, _M0FP45forma6topopt3cmd6worker9add__case as addCase, _M0FP45forma6topopt3cmd6worker5force as force, _M0FP45forma6topopt3cmd6worker7prepare as prepare, _M0FP45forma6topopt3cmd6worker4step as step, _M0FP45forma6topopt3cmd6worker11error__unit as errorUnit, _M0FP45forma6topopt3cmd6worker11read__value as read }
