(function (root) {
  'use strict';
  const {esc, registerDesign} = UI;
  const lines = text => String(text).split('\n').filter(Boolean).slice(0,30);
  const fields = [{k:'title',label:'标题',type:'text'},{k:'items',label:'选项（每行一项）',type:'textarea'}];
  registerDesign('taskChecks','任务清单','group','list','逐项勾选，显示完成数量',
    {title:'交付检查',items:'核对文字与链接\n确认手机排版\n导出工程文件'},fields,
    p => '<section class="jx-box" onchange="this.querySelector(\'output\').textContent=this.querySelectorAll(\'input:checked\').length">'+
      '<strong>'+esc(p.title)+'</strong>　<output>0</output> / '+lines(p.items).length+
      lines(p.items).map(t=>'<label style="display:block;padding:8px 0"><input type="checkbox"> '+esc(t)+'</label>').join('')+'</section>');
  registerDesign('quickFilter','列表搜索','group','list','按关键词即时筛选列表',
    {title:'资料目录',items:'字体规范\n颜色和间距\n登录表单\n状态反馈'},fields,
    p => '<section class="jx-box"><strong>'+esc(p.title)+'</strong><input type="search" aria-label="搜索列表" placeholder="搜索…" style="width:100%;margin:12px 0;padding:9px;border:1px solid var(--line);border-radius:6px" oninput="for(const li of this.nextElementSibling.children)li.hidden=!li.textContent.toLowerCase().includes(this.value.trim().toLowerCase())"><ul style="padding-left:18px;margin:0">'+
      lines(p.items).map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></section>');
  registerDesign('estimate','费用计算','form','stat','拖动数量，计算总价',
    {title:'每月费用',price:29},[fields[0],{k:'price',label:'单价',type:'range',min:1,max:999,step:1}],
    p => {
      const price = Math.max(1,Math.min(999,Math.round(Number(p.price)||1)));
      return '<section class="jx-box"><strong>'+esc(p.title)+'</strong><p>单价 ¥'+price+'</p><input style="width:100%" aria-label="数量" type="range" min="1" max="100" value="1" oninput="this.nextElementSibling.textContent=this.value+\' 份 · ¥\'+this.value*'+price+'"><output>1 份 · ¥'+price+'</output></section>';
    });
  const block = (type,params={},children=[]) => ({type,params,children});
  const heading = text => block('heading',{text});
  const card = (title,desc,tag='') => block('card',{title,desc,tag});
  const grid = (...kids) => block('grid',{cols:kids.length},kids);
  const hero = (title,sub,primary,tone='deep',align='left') => block('hero',{title,sub,primary,tone,align,eyebrow:'',secondary:''});
  const stat = (label,value,note) => block('stat',{label,value,note});
  const form = (title,labels,submit) => block('form',{title,desc:'',submit},labels.map(label=>block('input',{label,placeholder:'请输入'+label})));
  const faq = (title,answer,open=false) => block('disclosure',{title,answer,open});
  const sources = {
    mui:['Material UI','海外','https://mui.com/material-ui/','mui'],
    ant:['Ant Design Pro','国内','https://github.com/ant-design/ant-design-pro/tree/master/src/pages/','ant-pro'],
    arco:['Arco Design Pro','国内','https://github.com/arco-design/arco-design-pro/tree/main/arco-design-pro-next/src/pages/','arco'],
    bootstrap:['Bootstrap','海外','https://getbootstrap.com/docs/5.3/examples/','bootstrap'],
    tabler:['Tabler','海外','https://github.com/tabler/tabler/blob/dev/preview/pages/','tabler']
  };
  const entries = [];
  function add(source,path,name,accent,blocks) {
    const [author,region,url,license] = sources[source];
    entries.push({name,author,region,accent,url:url+path,license,blocks});
  }
  function popular(key,name,downloads,accent,blocks) {
    const admin = key === 'admin-lte';
    const pkg = admin ? key : 'startbootstrap-'+key;
    entries.push({name,author:admin?'AdminLTE':'Start Bootstrap',region:'海外',
      url:admin?'https://github.com/ColorlibHQ/AdminLTE':'https://github.com/StartBootstrap/'+pkg,
      license:key,package:pkg,downloads,accent,blocks});
  }
  popular('admin-lte','AdminLTE · 经营看板',95947,'#007c85',[
    heading('实时经营看板'),grid(stat('新订单','150','今日'),stat('跳出率','53%','近七天'),stat('新增用户','44','已注册'),stat('独立访问','65','今日')),
    grid(block('meterCard',{title:'销售目标达成率',value:83}),block('meterCard',{title:'会员续订率',value:62})),
    block('quickFilter',{title:'地区销售排行',items:'上海 · 46 单\n广州 · 38 单\n成都 · 31 单'})]);
  popular('sb-admin-2','SB Admin 2 · 项目总览',4665,'#4e73df',[
    heading('项目总览'),grid(stat('本月收入','¥40,000','同比 +12%'),stat('年度收入','¥215,000','截至本月'),stat('待处理','18','条申请')),
    grid(block('section',{title:'项目进度',bg:'card'},['数据迁移','销售跟进','账户设置'].map((title,i)=>block('meterCard',{title,value:40+i*25}))),
      block('taskChecks',{title:'上线准备',items:'核对域名\n更新帮助中心\n检查移动端\n确认发布窗口'}))]);
  popular('sb-admin','SB Admin · 业务后台',1404,'#1066d4',[
    heading('业务后台'),grid(card('处理中','12 条申请','进行中'),card('待复核','4 份资料','提醒'),card('已完成','86 条记录','已归档')),
    block('quickFilter',{title:'成员数据表',items:'林晓　　设计师　　　杭州　　设计一组\n方雨　　项目经理　　北京　　产品二组\n江帆　　开发工程师　上海　　研发一组'})]);
  popular('simple-sidebar','Simple Sidebar · 文档导航',468,'#385673',[
    grid(block('quickFilter',{title:'使用手册',items:'概览\n工作区设置\n成员与权限\n资源管理\n导出与分享'}),
    block('section',{title:'开始使用工作区',sub:'从左侧目录查找需要的功能。',bg:'card'},[faq('创建空间','在首页创建空间，填写团队名称和项目简介。',true),faq('邀请成员','打开成员设置并选择协作权限。')]))]);
  popular('creative','Creative · 创意工作室',346,'#c74b2a',[
    hero('让品牌拥有自己的声音','从策略到视觉，陪伴独立品牌成长。','了解服务','deep','center'),
    heading('我们的服务'),grid(card('品牌策略','定位与命名','01'),card('视觉识别','标志与字体','02'),card('数字体验','网页与应用','03'),card('品牌传播','内容与发布','04')),
    block('quote',{text:'从一次对话开始，聊聊你的想法。',source:'创意工作室'})]);
  popular('agency','Agency · 设计团队',281,'#9b6507',[
    hero('一起做些好作品','欢迎来到山谷设计事务所','浏览作品','deep','center'),
    heading('精选项目'),grid(card('林间','户外用品视觉系统','品牌'),card('岸线','旅行杂志改版','出版'),card('回声','音乐节线上体验','网站')),
    block('timeline',{title:'我们的故事',items:'2018 · 工作室成立\n2021 · 成立数字设计组\n2025 · 开放设计档案'})]);
  popular('clean-blog','Clean Blog · 专栏首页',243,'#007480',[
    hero('在路上','城市漫游与日常观察','阅读文章','deep','center'),
    card('河岸边的旧书店','一间小店与它的三代读者。','林禾 · 12 月 5 日'),card('末班电车开往哪里','沿着老线路，重新认识街区。','叶青 · 11 月 28 日'),
    card('冬日市场的清晨','从第一炉面包出炉写起。','南舟 · 11 月 16 日')]);
  add('mui','getting-started/templates/marketing-page/','Material UI · 产品发布','#1261cb',[
    hero('团队的下一版工作空间','把项目、反馈和进度汇集在同一个地方。','开始使用','deep','center'),
    heading('产品亮点'),grid(card('灵活布局','自由组织每个视图'),card('实时协作','邀请同事参与评审'),card('版本管理','随时回顾历史记录')),
    heading('常见问题'),faq('如何开始？','创建空间，选择第一份模板。'),faq('可以导出吗？','在文件菜单中选择导出。')]);
  add('ant','dashboard/analysis','运营分析','#2456bc',[
    heading('本月经营概览'),grid(stat('访问量','18,240','本月累计'),stat('订单','826','已完成'),stat('转化率','4.53%','站点整体')),
    grid(block('meterCard',{title:'月度目标',value:76}),block('meterCard',{title:'回访比例',value:42})),block('quickFilter',{title:'访问来源',items:'自然搜索 · 42%\n直接访问 · 36%\n内容推荐 · 22%'})]);
  add('ant','dashboard/workplace','团队工作台','#117c75',[
    block('profileCard',{avatar:'林',title:'早上好，林遥',role:'创意组 · 本周有 3 项交付'}),
    heading('正在推进'),grid(card('品牌手册','等待校对','设计'),card('展览页面','交互联调','开发'),card('访谈笔记','整理反馈','研究')),
    grid(block('taskChecks'),block('timeline',{title:'团队动态',items:'周一 · 需求会\n周三 · 方案评审\n周五 · 发布'}))]);
  add('ant','account/settings','通知偏好','#6959bb',[
    heading('账户设置'),grid(block('quickFilter',{title:'设置目录',items:'基本信息\n账号安全\n消息通知'}),block('section',{title:'消息通知',bg:'card'},['项目更新','评论提醒','周报'].map(label=>block('switch',{label,desc:'接收相关动态',on:true}))))]);
  add('arco','list/card','素材卡片墙','#8c532b',[
    heading('设计资源目录'),block('quickFilter',{title:'按名称查找',items:'字体样本\n组件清单\n品牌色谱\n动效参考'}),
    grid(card('字体样本','中英文标题规范','Aa'),card('组件清单','表单与导航','UI'),card('品牌色谱','基础色与辅助色','色彩')),
    grid(card('动效参考','交互过渡','运动'),card('图标合集','线性符号','图形'),card('版式指南','留白与节奏','排版'))]);
  add('arco','form/step','项目申请','#1569a6',[
    heading('创建一个项目'),grid(block('timeline',{title:'申请步骤',items:'填写基本信息\n确认分工\n提交审核'}),form('基本信息',['项目名称','项目简介','项目周期'],'下一步')),block('meterCard',{title:'填写进度',value:33})]);
  add('arco','dashboard/monitor','直播监控面板','#a33963',[
    hero('城市漫游 · 直播间','机位 01　主画面　｜　示例数据','','deep'),
    grid(stat('在线观众','1,260','当前'),stat('互动','348','累计'),stat('播放时长','42 分钟','本场')),
    grid(block('taskChecks',{title:'开播检查',items:'检查收音\n确认字幕\n检查画质'}),block('meterCard',{title:'内容进度',value:68}))]);
  add('bootstrap','heroes/','产品首屏','#4947b9',[
    hero('把一周的灵感，装进一本刊物','从一段文字开始，邀请伙伴共同编辑。','创建第一期','tint','center'),
    grid(card('收集','把随手记留在一处'),card('编辑','自由组合图文和章节'),card('分享','生成可阅读的页面'))]);
  add('bootstrap','pricing/','订阅定价','#176a50',[
    block('heading',{text:'选择适合你的方案',align:'center',level:'h1'}),
    grid(card('¥0 / 月','单人草稿与预览','个人'),card('¥29 / 月','共享项目与版本管理','团队'),card('¥89 / 月','多人协作与权限管理','工作室')),
    block('estimate'),faq('可以更换方案吗？','可以按实际需求调整方案。')]);
  add('bootstrap','blog/','独立杂志','#8b462d',[
    block('navbar',{brand:'野外笔记',links:'专栏,城市,自然',cta:'订阅',sticky:false}),
    hero('沿着河流，重新认识一座城','十二公里的步行路线，四处被忽略的风景。','阅读本期'),
    grid(card('街巷里的老书房','小店与城市记忆','人物'),card('在桥下听雨','一份四月的田野录音','声音')),
    block('quote',{text:'一座城的细节，藏在慢下来的路上。',source:'编辑手记'})]);
  add('tabler','tasks.astro','任务看板','#146c81',[
    heading('发布计划'),grid(...['待安排','进行中','待复核'].map((title,i)=>block('taskChecks',{title,items:['整理需求\n分配任务','制作原型\n校对文案','移动端检查\n导出文件'][i]}))),block('meterCard',{title:'里程碑',value:56})]);
  add('tabler','faq.astro','帮助中心','#5548a5',[
    hero('有什么可以帮你？','常用问题和操作指引','','tint','center'),faq('如何开始？','从模板广场选择一个版式，插入图板后再编辑。',true),
    faq('怎样调整版式？','选中模块，使用右侧排版工具。'),faq('如何备份？','打开文件菜单，另存工程 JSON。')]);
  add('tabler','settings.astro','个人资料页','#995529',[
    heading('个人资料'),grid(block('profileCard',{title:'周一',avatar:'周',role:'独立编辑'}),form('基本资料',['显示名称','个人简介'],'保存设置')),
    block('switch',{label:'公开作品集',desc:'在主页展示选定的作品',on:false})]);
  for (const [type,name] of [['taskChecks','交互清单'],['quickFilter','搜索过滤'],['estimate','数量计价'],['disclosure','折叠问答']]) {
    entries.push({name,author:'积木 UI',region:'功能插件',blocks:[block(type)],accent:'#305dc1'});
  }
  function generated(plan) {
    return [block('heading',{text:plan.title,level:'h1',align:plan.align}),
      block('text',{content:plan.subtitle,align:plan.align,size:16}),
      block('grid',{cols:plan.columns,gap:plan.gap},plan.items.map(item=>card(item.title,item.desc)))];
  }
  const licenses = {"admin-lte": "The MIT License (MIT)\n\nCopyright (c) 2014-2023 ColorlibHQ\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of\nthis software and associated documentation files (the \"Software\"), to deal in\nthe Software without restriction, including without limitation the rights to\nuse, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of\nthe Software, and to permit persons to whom the Software is furnished to do so,\nsubject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS\nFOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR\nCOPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER\nIN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN\nCONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.\n", "agency": "The MIT License (MIT)\n\nCopyright (c) 2013-2023 Start Bootstrap LLC\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in\nall copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN\nTHE SOFTWARE.\n", "ant-pro": "MIT License\n\nCopyright (c) 2019-present Alipay.inc\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n", "arco": "MIT License\n\nCopyright (c) 2021 Bytedance, Inc. and its affiliates.\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.", "bootstrap": "The MIT License (MIT)\n\nCopyright (c) 2011-2024 The Bootstrap Authors\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in\nall copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN\nTHE SOFTWARE.\n", "clean-blog": "The MIT License (MIT)\n\nCopyright (c) 2013-2023 Start Bootstrap LLC\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in\nall copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN\nTHE SOFTWARE.\n", "creative": "The MIT License (MIT)\n\nCopyright (c) 2013-2023 Start Bootstrap LLC\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in\nall copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN\nTHE SOFTWARE.\n", "mui": "MIT License\n\nCopyright (c) 2014 Call-Em-All\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n", "sb-admin-2": "The MIT License (MIT)\n\nCopyright (c) 2013-2021 Start Bootstrap LLC\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in\nall copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN\nTHE SOFTWARE.\n", "sb-admin": "The MIT License (MIT)\n\nCopyright (c) 2013-2023 Start Bootstrap LLC\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in\nall copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN\nTHE SOFTWARE.\n", "simple-sidebar": "The MIT License (MIT)\n\nCopyright (c) 2013-2023 Start Bootstrap LLC\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in\nall copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN\nTHE SOFTWARE.\n", "tabler": "The MIT License (MIT)\n\nCopyright (c) 2018-2026 The Tabler Authors\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in\nall copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN\nTHE SOFTWARE.\n"};
  root.DesignTemplates = {entries,generated,licenses};
})(window);
