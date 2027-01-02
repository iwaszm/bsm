export const style=`
*{box-sizing:border-box}
body{margin:0;font:17px Arial,Helvetica,sans-serif;color:#111;background:white}
body.bsm{color:#fafafa;background:#222}
a{color:inherit;text-underline-offset:.2em}
a:focus,input:focus,button:focus,select:focus{outline:3px solid #e49a00;outline-offset:2px}
.panel{max-width:32em;padding:1.2em;margin:auto}
h1{font-size:1.45em;margin:1.2em 0 .7em}
input,select,button,.choice{font:inherit;display:block;padding:.65em;width:100%;margin:.5em 0;border:1px solid;border-radius:.32em}
button{color:#fff;background:#222;cursor:pointer;border:2px solid currentColor}
.bsm button{background:#ffcf00;color:#171717;border-color:#ffcf00;font-weight:bold}
label{display:block;margin-top:1em}
.panel p{line-height:1.5}

:root{--bg-card:#383838;--text-main:#fff;--text-muted:#aaa;--hover-bg:#444;--ubahn-blue:#0063A5;--db-red:#EC0016;--ice-bg:#f5f5f5;--ice-text:#111;--ice-border:#999}
.board{min-height:100vh;overflow:hidden}
.bsm.board{font:12px/1.5 Inter,sans-serif;background:#2b2b2b;color:#fff}
.product-ferry{border-left-color:#007b85}
.product-ferry .line-badge{background:#007b85;color:white}
.card-sub-info{display:flex;align-items:center;margin-top:3px;font-size:11px;color:#aaa;line-height:1;white-space:nowrap;overflow:hidden;gap:6px}
.top,.bottom,#list{position:absolute;left:14px;right:14px}
.top{top:10px;height:32px;line-height:28px}
.top a{text-decoration:none;display:block}
#reset{float:right;text-decoration:underline;font-size:14px}
#reset[hidden]{display:none}
#list a{text-decoration:none}
.kindle .line:focus-visible{outline-offset:-4px}
.kindle #reset:not([hidden])+#station{max-width:calc(100% - 155px)}
#station{font-weight:bold;font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#settings{float:right;margin-left:12px;font-size:14px}
.bottom{bottom:8px;color:#aaa;text-align:center}
#list{top:48px;bottom:32px;margin:0;padding:0;list-style:none;overflow:hidden;display:-webkit-flex;display:flex;-webkit-flex-flow:column wrap;flex-flow:column wrap;align-content:flex-start}
#list>li{-webkit-flex:none;flex:none;width:100%}
.kindle.board{font:20px/1.25 Arial,Helvetica,sans-serif;color:black;background:white}
.kindle #list,.kindle .top,.kindle .bottom{left:10px;right:42px;max-width:790px;margin:0 auto}
.kindle .top{font:italic 14px/18px Arial,sans-serif;top:14px;text-align:right}
.kindle #station{font:inherit;float:left;max-width:54%}
.kindle #list{top:38px;bottom:82px}
.kindle .bottom{color:black;font-size:14px;line-height:48px}
.kindle .rotate-btn{display:block;text-decoration:none}
.rotate-left-btn{float:left}
.kindle .bottom{border-top:2px solid #000;padding-top:10px}
.bsm .rotate-btn{display:none}
.kindle .time{font-size:20px}
.kindle .cancel-text{color:black;font-size:15px}
@media(max-width:600px){
  .kindle.board{font-size:18px}
  .kindle #list,.kindle .top,.kindle .bottom{left:8px;right:34px}
  .kindle .time{font-size:18px}
}
@media(max-width:480px){
  .kindle .time{width:auto}
  .kindle .line{width:64px;font-size:22px}
  .kindle .dest{font-size:16px}
}
.kindle.rotate-left,.kindle.rotate-right{position:absolute;width:100vh;height:100vw;min-height:0;transform-origin:top left}
.kindle.rotate-left{transform:translateY(100vh) rotate(-90deg)}
.kindle.rotate-right{transform:translateX(100vw) rotate(90deg)}
#pause{display:none}
.sleep{background:#000!important;color:#aaa!important}
.sleep .top,.sleep .bottom,.sleep #list{display:none}
.sleep #pause{display:block;position:absolute;top:0;left:0;width:100%;height:100%;text-align:center;line-height:100vh;font-size:20vw;text-decoration:none}

/* Original kindle_vrr.html row metrics and 600px breakpoint. */
    .row {
      border-bottom: 2px solid #000;
      padding: 10px 0;
      overflow: hidden;
    }

    .line {
      float: left;
      position: relative;
      width: 96px;
      height: 52px;
      border: 2px solid #000;
      text-align: center;
      font-size: 30px;
      line-height: 52px;
      font-weight: bold;
      margin-right: 12px;
      overflow: hidden;
      box-sizing: border-box;
    }

    .line-active {
      background: #000;
      color: #fff;
    }

    .platform-two {
      position: absolute;
      top: 5px;
      right: 6px;
      font-size: 15px;
      line-height: 0;
    }

    .time {
      float: right;
      width: 178px;
      text-align: right;
      font-weight: bold;
      white-space: nowrap;
      margin-left: 8px;
      line-height: 52px;
    }

    .delay {
      display: inline-block;
      font-size: 16px;
      line-height: 1;
      font-style: italic;
      font-weight: normal;
      vertical-align: baseline;
      margin-right: 3px;
    }

    .time-small {
      font-size: 16px;
      line-height: 1;
      font-weight: normal;
      vertical-align: baseline;
    }

    .time-number,
    .time-clock {
      font-size: 34px;
      line-height: 1;
      font-weight: bold;
      vertical-align: baseline;
    }

    .dest {
      overflow: hidden;
      font-size: 24px;
      line-height: 52px;
      font-weight: bold;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .history-badge {
      display: inline-block;
      margin-left: 6px;
      font-size: 16px;
      font-weight: normal;
      vertical-align: 2px;
      white-space: nowrap;
    }

    .rotate-btn {
      width: 56px;
      min-width: 56px;
      height: 48px;
      min-height: 48px;
      padding: 0;
      line-height: 44px;
      text-align: center;
      background: #fff;
      color: #000;
      border: 2px solid #000;
      font-size: 20px;
      font-weight: bold;
    }

    .rotate-row {
      border-top: 2px solid #000;
      margin-top: 12px;
      padding-top: 10px;
      overflow: hidden;
    }

    .rotate-right-btn {
      float: right;
    }

    body.rotate-left .rotate-left-btn,
    body.rotate-right .rotate-right-btn {
      background: #000;
      color: #fff;
    }

    @media (max-width: 600px) {
      .line {
        width: 82px;
        height: 48px;
        font-size: 27px;
        line-height: 48px;
        margin-right: 8px;
      }

      .time {
        width: 158px;
        line-height: 48px;
      }

      .delay,
      .time-small {
        font-size: 14px;
      }

      .time-number,
      .time-clock {
        font-size: 31px;
      }

      .dest {
        font-size: 21px;
        line-height: 48px;
      }

      .history-badge {
        font-size: 14px;
        margin-left: 4px;
      }
    }
`
