# -*- coding: utf-8 -*-
import json

# team -> list of [chinese_name, pos_code, age, value_text, nationality_text]
# pos_code in GK/CB/LB/RB/CDM/CM/CAM/LW/RW/ST
# value_text like "175k","1.00m","-"
# nationality "China" -> CN else FOR

DATA = {
"南通支云": [
["李冠希","GK",27,"175k","China"],["聂旭冉","GK",29,"50k","China"],["吕靳","GK",19,"-","China"],
["郭子仪","GK",20,"-","China"],["周祉珩","LB",20,"75k","China"],["沈超","CB",21,"125k","China"],
["杜雅尔丹","CB",29,"100k","FOR"],["胡鸣飞","CB",33,"50k","China"],["蔺国玉","CB",26,"50k","China"],
["刘伟","CB",33,"50k","China"],["罗歆","CB",36,"10k","China"],["吴星宇","LB",26,"100k","China"],
["徐辉","RB",27,"150k","China"],["叶道驰","RB",25,"100k","China"],["邓宇彪","CDM",29,"100k","China"],
["刘鍏成","CDM",28,"75k","China"],["江嘉鹏","CM",22,"25k","China"],["卢卡斯·卡尔","CM",30,"900k","FOR"],
["安屹斐","CM",28,"200k","China"],["张敬哲","LW",31,"50k","China"],["李星贤","CAM",21,"75k","China"],
["叶柳","LW",20,"25k","China"],["阿尔多·卡卢卢","RW",30,"1.00m","FOR"],["贾博衍","RW",22,"225k","China"],
["阮杨","RW",32,"50k","China"],["冈萨雷斯","ST",27,"450k","FOR"],["凌杰","ST",23,"75k","China"],
["赞哈尔·别什塔汗","ST",24,"50k","China"],["南小恒","ST",30,"25k","China"],["戴源基","ST",20,"-","China"],
],
"广东广州豹": [
["肖嘉旗","GK",21,"200k","China"],["薛思博","GK",18,"75k","China"],["陈俊旭","GK",26,"50k","China"],
["刘浪舟","CB",23,"100k","China"],["廖均健","CB",32,"100k","China"],["韩轩","CB",31,"75k","China"],
["邓彪","CB",31,"75k","China"],["姜积弘","CB",36,"10k","China"],["肖宇涵","CB",18,"-","China"],
["王建明","RB",33,"75k","FOR"],["侯煜","CDM",25,"200k","China"],["王俊杰","CM",21,"75k","China"],
["肖锟","CDM",31,"50k","China"],["田嘉睿","CM",23,"25k","China"],["黄晟豪","CDM",19,"25k","China"],
["王贺毅","CM",17,"-","China"],["蔡浩畅","CM",27,"50k","China"],["刘斌","LW",28,"75k","China"],
["尼康","CAM",34,"450k","FOR"],["卡马拉","LW",27,"900k","FOR"],["王昊斌","LW",20,"125k","China"],
["梁学铭","LW",31,"100k","China"],["高华泽","RW",28,"100k","China"],["王靖斌","RW",31,"75k","China"],
["段云子","ST",31,"75k","China"],["若昂·卡洛斯","ST",31,"400k","FOR"],["杨浩","ST",22,"100k","China"],
["魏文宁","ST",18,"-","China"],
],
"陕西联合": [
["何立攀","GK",25,"125k","China"],["栾毅","GK",21,"50k","China"],["赵石","GK",33,"25k","China"],
["余彦","CB",23,"50k","China"],["努尔艾力·吐尔逊阿力","CB",21,"25k","China"],["孟繁宁","RB",21,"25k","China"],
["金文旭","RB",19,"-","China"],["梁少文","CB",24,"125k","China"],["马晟","CB",29,"100k","China"],
["文俊杰","CB",29,"75k","China"],["郭五岳","CB",19,"50k","China"],["江文豪","LB",26,"50k","China"],
["糜昊伦","LB",33,"50k","China"],["王佳楠","RB",33,"50k","FOR"],["魏志伟","CM",21,"50k","China"],
["钱若凡","CM",20,"-","China"],["曹康","CM",33,"50k","China"],["达莱霍·伊兰杜斯特","CAM",28,"700k","FOR"],
["拉扬·埃尔阿兹拉克","CAM",27,"400k","FOR"],["马海威","CAM",22,"125k","FOR"],["王子铎","CAM",25,"75k","China"],
["唐天翼","RW",19,"25k","China"],["王世杰","ST",22,"50k","China"],["阿斯特里特·塞尔马尼","ST",29,"750k","FOR"],
["钟文","ST",21,"100k","China"],["夏合扎提·吾加合买提","ST",20,"75k","China"],["冯伯元","ST",31,"50k","China"],
["冷霁轩","ST",25,"25k","China"],["杨硕","ST",17,"-","China"],
],
"广西恒宸": [
["张健智","GK",26,"100k","China"],["梁琨","GK",22,"75k","China"],["戴嘉彤","GK",21,"25k","China"],
["苑修诚","CB",29,"125k","China"],["栾昊东","CB",28,"100k","China"],["张子健","CB",29,"75k","China"],
["吕佳强","CB",21,"50k","China"],["张兆致","CB",22,"25k","China"],["陈关键","CB",22,"25k","China"],
["苏毕·阿布力米提","CB",24,"25k","China"],["李思琦","RB",29,"100k","China"],["鲁茸锴翥","CDM",25,"100k","China"],
["梁益彬","CM",21,"100k","China"],["陈栋涛","CM",20,"75k","China"],["嵇鑫龙","CM",21,"75k","China"],
["任康康","CM",25,"75k","China"],["吉天乐","CM",21,"75k","China"],["陆俊辉","CM",21,"50k","China"],
["戴明","CM",19,"25k","China"],["拉蒂·阿尔达齐什维利","CM",28,"450k","FOR"],["洛伊克·拉普桑","LW",30,"800k","FOR"],
["诺埃尔·姆博","ST",27,"175k","FOR"],["游耀兴","ST",24,"50k","FOR"],["魏超伦","ST",26,"50k","China"],
["宁伟辰","ST",30,"25k","China"],["岑李逸","ST",23,"25k","China"],["陈宝轩","ST",17,"-","China"],
],
"长春亚泰": [
["安智诚","GK",19,"50k","China"],["董一凡","GK",34,"50k","China"],["吴亚轲","GK",35,"25k","China"],
["魏凯乐","GK",21,"10k","China"],["李强","RB",28,"100k","China"],["樊厚泰","CB",21,"75k","China"],
["吴俊杰","CB",23,"75k","China"],["杜恺乐","LB",19,"50k","China"],["康斯坦丁·赖纳","CB",29,"375k","FOR"],
["陈国良","CB",27,"100k","China"],["景泊羲","CB",20,"75k","China"],["田子熠","CB",25,"75k","China"],
["孙国良","CB",35,"10k","China"],["卢一鸣","CB",22,"-","China"],["刘子恒","LB",24,"10k","China"],
["本哈杜什","RB",30,"100k","FOR"],["陈序煌","CDM",23,"100k","China"],["迪力依米提·土地","CDM",27,"75k","China"],
["武之程","CDM",19,"50k","China"],["王伟溥","CDM",32,"25k","China"],["凌传滨","CM",22,"25k","China"],
["木哈买提","CM",21,"10k","China"],["吕品","CM",31,"25k","China"],["周大地","LW",30,"75k","China"],
["何鑫","CAM",21,"50k","China"],["胡安·卡米洛","LW",29,"400k","FOR"],["樊超","LW",22,"75k","China"],
["江梓磊","RW",29,"100k","China"],["奥莫伊胡安弗","ST",32,"300k","FOR"],["孙锡鹏","ST",27,"75k","China"],
["吕凯文","ST",23,"50k","FOR"],["谭龙","ST",38,"25k","China"],["耿泰立","ST",26,"10k","China"],
],
"延边龙鼎": [
["寇家豪","GK",27,"200k","China"],["王浩丞","GK",22,"25k","China"],["李圣民","GK",20,"25k","China"],
["车泽平","CB",21,"25k","China"],["徐继祖","CB",28,"175k","China"],["劳烈斯","CB",30,"150k","FOR"],
["段德智","CB",24,"100k","China"],["胡梓谦","CB",25,"100k","China"],["朴世豪","RB",35,"25k","China"],
["金泰延","RB",37,"10k","China"],["许文光","CM",22,"75k","China"],["李世斌","CM",21,"50k","China"],
["李润浩","CM",20,"50k","China"],["李锡珉","CM",21,"25k","China"],["杨二海","CM",22,"25k","China"],
["潘炫宇","CM",19,"-","China"],["黄子明","CM",19,"-","China"],["多明戈斯","CM",26,"600k","FOR"],
["崔泰旭","CAM",20,"100k","China"],["陈克强","CAM",27,"25k","China"],["王子豪","CAM",32,"25k","China"],
["乔瓦尼","LW",29,"500k","FOR"],["黄振飞","LW",27,"150k","China"],["何朕宇","LW",25,"-","China"],
["福布斯","ST",35,"100k","FOR"],["宗轩宇","ST",19,"25k","China"],["金星道","ST",17,"25k","China"],
["曲彦衡","ST",19,"25k","China"],["崔炫友","ST",20,"-","China"],
],
"深圳青年人": [
["刘浩然","GK",21,"75k","China"],["麦高崚","GK",28,"25k","China"],["陈梓荣","GK",28,"25k","China"],
["程月磊","GK",38,"10k","China"],["杜加利奇","CB",33,"300k","FOR"],["梁诺恒","CB",31,"100k","FOR"],
["黄嘉俊","CB",31,"50k","China"],["郑志明","CB",27,"25k","China"],["朱冠涛","LB",21,"100k","China"],
["孙沁涵","RB",26,"150k","China"],["陈宇浩","RB",24,"100k","China"],["史堉铖","CDM",25,"150k","China"],
["甘先浩","CM",24,"125k","China"],["陈雅俊","CDM",27,"75k","China"],["谢宝贤","CM",29,"50k","China"],
["钟浩然","CM",32,"100k","China"],["赵英杰","CM",34,"50k","China"],["周鑫","RW",28,"75k","China"],
["商隐","LW",37,"10k","China"],["罗德里格","LW",33,"275k","FOR"],["刘小龙","LW",23,"75k","China"],
["袁博涵","LW",16,"-","China"],["苏缘杰","RW",31,"100k","China"],["苏宇亮","RW",21,"75k","China"],
["乔尔·诺贝尔","ST",30,"150k","FOR"],["黄开俊","ST",20,"75k","China"],["赵世杰","ST",27,"75k","China"],
["王志成","ST",20,"50k","China"],["林泽锋","ST",27,"25k","China"],["胡明","ST",36,"10k","China"],
],
"南京城市": [
["杨超","GK",33,"75k","China"],["奚安杰","GK",22,"50k","China"],["郑昊","GK",24,"-","China"],
["肖开提江·塔依尔","CB",25,"75k","China"],["王夕杰","CB",32,"50k","China"],["赵诚乐","CB",31,"50k","China"],
["翟肇宇","CB",32,"25k","China"],["魏铭赫","CB",23,"25k","China"],["董华阳","CB",23,"-","China"],
["刘乐","LB",37,"10k","China"],["向荣峻","RB",22,"50k","China"],["杨德江","CDM",22,"75k","China"],
["安邦","CM",21,"50k","China"],["付尚","CM",27,"50k","China"],["周禹昊","CM",20,"25k","China"],
["韩启哲","CM",26,"-","China"],["杨子琪","CM",21,"-","China"],["朱启文","CM",25,"75k","China"],
["郑雪健","CM",25,"50k","China"],["黄炜","CAM",34,"100k","FOR"],["恩戈姆","LW",27,"450k","FOR"],
["杨贺","LW",36,"10k","China"],["马富宇","RW",25,"50k","China"],["胡人天","RW",35,"10k","China"],
["布鲁诺·巴约","ST",30,"450k","FOR"],["维托尔","ST",27,"400k","FOR"],["董洪麟","ST",30,"100k","China"],
["孟振","ST",26,"100k","China"],["胡靖航","ST",29,"25k","China"],["外力·库尔班","ST",20,"-","China"],
],
"宁波队": [
["陈星","GK",22,"50k","China"],["林翔","GK",34,"25k","China"],["夏宇鹏","GK",20,"25k","China"],
["汪庆华","GK",18,"-","China"],["尚可风","CB",28,"75k","China"],["姚棣然","CB",30,"75k","China"],
["刘洋","CB",35,"25k","China"],["邹侑容","CB",19,"10k","China"],["李梓帆","CB",19,"-","China"],
["苏士豪","LB",26,"50k","China"],["柏佳骏","LB",35,"10k","China"],["祁鑫磊","RB",27,"100k","China"],
["徐友刚","RB",30,"75k","China"],["林朝灿","CM",20,"25k","China"],["水淼","CDM",18,"10k","China"],
["周杨杰","CM",19,"10k","China"],["肖元浩","CM",21,"-","China"],["姚俊宇","CM",18,"-","China"],
["莱奥·奇塔迪尼","CM",32,"300k","FOR"],["高海生","CM",29,"100k","China"],["陈骜","CM",26,"25k","China"],
["曲格平","CM",21,"25k","China"],["斯特凡·托莫维奇","CAM",24,"800k","FOR"],["张凌峰","CAM",29,"50k","China"],
["吴润东","CAM",18,"-","China"],["庞开元","LW",20,"75k","China"],["刘越","LW",29,"75k","China"],
["周俊辰","LW",26,"50k","China"],["莱昂纳多","ST",33,"125k","FOR"],["林文凯","ST",21,"50k","China"],
["门阳","ST",35,"25k","China"],["周俊豪","ST",19,"25k","China"],
],
"定南赣联": [
["杜佳","GK",33,"50k","China"],["杨晨","GK",26,"25k","China"],["肖元鸣","GK",20,"-","China"],
["李嘉荣","LB",20,"-","China"],["达西埃尔","CB",29,"400k","FOR"],["杜君鹏","CB",35,"25k","China"],
["王思寒","CB",34,"25k","China"],["朱明鑫","CB",27,"-","China"],["杨博文","CB",20,"-","China"],
["张昱杰","LB",24,"25k","China"],["李智","LB",33,"25k","China"],["郝玉成","RB",21,"75k","China"],
["范博健","CM",29,"75k","China"],["程烨桐","CM",26,"75k","China"],["阎家豪","CDM",22,"25k","China"],
["高苏","CM",21,"-","China"],["陈志伟","CM",19,"-","China"],["朱家漩","CM",27,"100k","China"],
["胡家进","CM",21,"75k","China"],["陈柏良","CM",38,"10k","FOR"],["张子民","RW",26,"100k","China"],
["唐诗","LW",31,"100k","China"],["帕拉西奥斯","RW",33,"200k","FOR"],["埃里克斯","ST",31,"600k","FOR"],
["马成浩","ST",20,"125k","China"],["马塞尔·佩特罗夫","ST",20,"75k","FOR"],["韩雨辰","ST",18,"50k","China"],
["张瑞琦","ST",19,"-","China"],
],
"无锡吴钩": [
["朱悦琪","GK",31,"75k","China"],["郝柯森","GK",25,"25k","China"],["刘鹏飞","GK",20,"-","China"],
["周智轩","CB",20,"-","China"],["伊西奇","CB",31,"100k","FOR"],["林嘉豪","CB",28,"100k","China"],
["王子豪","CB",27,"50k","China"],["勾俊晨","CB",36,"10k","China"],["高镜淳","LB",22,"50k","China"],
["刘博洋","RB",29,"25k","China"],["吴雷","RB",29,"25k","China"],["唐瑞","CM",21,"-","China"],
["谢小凡","CM",28,"50k","China"],["周云逸","CM",25,"-","China"],["董铠宁","CM",26,"75k","China"],
["何巍","CM",29,"-","China"],["张永龙","CM",19,"25k","China"],["李博文","CM",20,"-","China"],
["艾合买提·吐尔逊江","CM",26,"100k","China"],["陈国康","RW",27,"-","China"],["易显龙","LW",25,"75k","China"],
["周品希","LW",25,"50k","China"],["尼古拉斯","LW",33,"250k","FOR"],["桂子涵","LW",23,"75k","China"],
["王一凡","LW",21,"50k","China"],["努尔达努斯·尼诺","ST",25,"450k","FOR"],["孟俊杰","ST",25,"100k","China"],
["李博希","ST",25,"25k","China"],["孙智轩","ST",21,"25k","China"],
],
"大连鲲城": [
["陈鹏","GK",19,"25k","China"],["马昆越","GK",25,"25k","China"],["隋维杰","GK",43,"10k","China"],
["赵佳楠","CB",22,"100k","China"],["徐东东","CB",24,"75k","China"],["刘士铭","CB",21,"25k","China"],
["郑伟杰","CB",19,"-","China"],["王文轩","CB",26,"100k","China"],["王耀鹏","CB",31,"50k","China"],
["林隆昌","CB",36,"10k","China"],["吕坤","RB",23,"100k","China"],["艾尔库提·艾萨扬","RB",22,"100k","China"],
["纪政玉","RB",32,"25k","China"],["崔明安","CDM",31,"50k","China"],["游司翰","CM",18,"25k","China"],
["张宏疆","CDM",29,"25k","China"],["徐建鹏","CM",24,"-","China"],["张世豪","CM",21,"-","China"],
["吴彦澍","CM",26,"175k","FOR"],["马毓均","CAM",23,"25k","China"],["闫奕涵","CAM",20,"-","China"],
["克里斯托弗·汉森","LW",32,"500k","FOR"],["雷文杰","LW",29,"75k","China"],["西里尔","RW",30,"250k","FOR"],
["刘云","RW",31,"100k","China"],["龙廷威","RW",22,"75k","China"],["穆谢奎","ST",39,"50k","FOR"],
["冯泽源","ST",24,"25k","China"],["闫鹏","ST",31,"25k","China"],["胡政君","ST",19,"25k","China"],
],
"苏州东吴": [
["刘宇","GK",31,"75k","China"],["阿斯汗","GK",21,"50k","China"],["雷智博","GK",21,"-","China"],
["宋博为","CB",24,"25k","China"],["袁俊杰","CB",20,"25k","China"],["田嘉豪","CB",19,"25k","China"],
["木斯塔汉·米吉提","CB",28,"75k","China"],["刘继强","CB",26,"50k","China"],["王玉龙","CB",23,"25k","China"],
["张建生","LB",26,"25k","China"],["埃斯特雷拉","CDM",30,"300k","FOR"],["陈荣","CM",25,"75k","China"],
["米尔扎提·艾力","CM",21,"50k","China"],["赵申澳","CDM",23,"50k","China"],["王剑聪","CM",21,"50k","China"],
["金强","CDM",33,"25k","China"],["金上","CM",32,"25k","China"],["高大伦","LW",29,"100k","China"],
["吴俊杰","CAM",24,"25k","China"],["罗萨","LW",32,"400k","FOR"],["龚芸杨","LW",22,"10k","China"],
["艾热法提·阿拉法特","RW",22,"75k","China"],["宋攀","RW",22,"50k","China"],["奥马尔·比吉耶尔","ST",32,"150k","FOR"],
["邰剑锋","ST",26,"50k","China"],["王滨涵","ST",21,"25k","China"],["何浩涵","ST",21,"25k","China"],
["余卓玮","ST",20,"-","China"],
],
"佛山南狮": [
["葛一凡","GK",21,"25k","China"],["史晓天","GK",36,"25k","China"],["高煜钦","GK",26,"10k","China"],
["秦皓卿","GK",19,"-","China"],["刘宗源","CB",23,"50k","China"],["金良宽","CB",24,"10k","China"],
["姚辉","CB",21,"10k","China"],["于贵哲","CB",21,"-","China"],["江伟胜","LB",27,"50k","China"],
["张兴博","LB",32,"50k","China"],["刘欢","LB",37,"10k","China"],["钱宇淼","RB",28,"100k","China"],
["江志钦","RB",18,"25k","China"],["阿布都瓦哈普·阿尼瓦尔","CM",26,"75k","China"],["牟梓涵","CM",20,"50k","China"],
["钟梓沁","CM",21,"50k","China"],["李睿跃","CDM",20,"50k","China"],["尹博文","CM",19,"50k","China"],
["史亮","CDM",37,"10k","China"],["喻泽安","CM",19,"-","China"],["张泽斌","CM",19,"-","China"],
["徐越","CM",26,"50k","China"],["安特维","LW",30,"300k","FOR"],["尼高拉斯","LW",24,"75k","FOR"],
["常飞亚","LW",33,"25k","China"],["德莱蒂奇","RW",32,"350k","FOR"],["黄楚淇","RW",22,"75k","China"],
["马梅","ST",29,"250k","FOR"],["郑钧蔚","ST",22,"25k","China"],["李逸卓","ST",19,"10k","China"],
["黄雍海","ST",21,"-","China"],
],
"梅州客家": [
["孙健祥","GK",26,"25k","China"],["王晗懿","GK",21,"10k","China"],["王泽好","GK",20,"-","China"],
["廖家骏","CB",23,"25k","China"],["李伟佳","CB",18,"-","China"],["温庆城","CB",17,"-","China"],
["杨云博","CB",18,"-","China"],["佩勒纳尔","CB",32,"225k","FOR"],["余炜廉","CB",28,"100k","FOR"],
["孙晓彬","CB",27,"100k","China"],["杨一虎","LB",35,"25k","China"],["温展霖","LB",18,"25k","China"],
["梁家豪","RB",20,"25k","China"],["王浩然","CDM",25,"75k","China"],["赖健涛","CM",17,"10k","China"],
["罗鸿宝","CM",19,"10k","China"],["李家润","CM",17,"10k","China"],["张恩祈","CM",18,"10k","China"],
["朱宝杰","CDM",37,"10k","China"],["张家杰","CM",23,"10k","China"],["冯刚","CM",33,"50k","China"],
["萨基","CAM",30,"450k","FOR"],["苏家杰","CAM",21,"10k","China"],["杨超声","RW",33,"75k","China"],
["维尼","ST",27,"500k","FOR"],
],
"石家庄功夫": [
["李学博","GK",26,"75k","China"],["李亚楠","GK",33,"25k","China"],["李毅豪","GK",21,"-","China"],
["龙宇壕","GK",21,"-","China"],["叶尔那尔·阿克木汗","CB",21,"10k","China"],["李京润","CB",26,"10k","China"],
["杨云","CB",37,"10k","China"],["牛梓屹","LB",27,"75k","China"],["赵舒豪","LB",28,"75k","China"],
["郑致云","LB",31,"50k","China"],["宋浩宇","RB",24,"75k","China"],["伊卜拉伊木·库尔班","RB",25,"25k","China"],
["单鹏飞","RB",33,"25k","China"],["杜智轩","CDM",24,"100k","China"],["潘奎","CDM",30,"50k","China"],
["郭凌淄","CM",20,"50k","China"],["张煜东","CDM",34,"25k","China"],["周文浩","CM",21,"25k","China"],
["赵晨玮","CM",19,"10k","China"],["刘宇宸","CM",20,"-","China"],["马俊亮","CM",28,"75k","China"],
["孙伟哲","CM",29,"25k","China"],["比达尔","CAM",29,"350k","FOR"],["肖嘉懿","CAM",22,"-","China"],
["刘白杨","LW",23,"50k","China"],["陈浩玮","RW",34,"25k","FOR"],["康拉德","ST",29,"250k","FOR"],
["多米尼克","ST",31,"150k","FOR"],["韩东","ST",25,"25k","China"],["苏俊启","ST",20,"-","China"],
],
}

MINS = {"GK":2,"CB":3,"LB":1,"RB":1,"CDM":2,"CM":2,"CAM":1,"LW":1,"RW":1,"ST":2}

def parse_val(v, age):
    if v == "-" or v is None:
        if age <= 20: return 25000
        if age <= 23: return 50000
        return 40000
    v = v.strip()
    if v.endswith("m"):
        return int(round(float(v[:-1]) * 1_000_000))
    if v.endswith("k") or v.endswith("Th."):
        return int(round(float(v[:-1 if v.endswith('k') else 4]) * 1_000))
    return 0

def nat_code(n):
    return "CN" if n == "China" else "FOR"

def build_squad(players):
    # players: list of [name,pos,age,val,nat]; attach value
    recs = []
    for p in players:
        name, pos, age, val, nat = p
        recs.append({"name":name,"pos":pos,"age":age,"val":parse_val(val,age),"nat":nat_code(nat)})
    # selection
    picked = []
    pool = list(range(len(recs)))
    # phase 1: coverage
    for pos, need in MINS.items():
        cnt = 0
        while cnt < need:
            cand = [i for i in pool if recs[i]["pos"] == pos]
            if not cand: break
            cand.sort(key=lambda i: recs[i]["val"], reverse=True)
            i = cand[0]
            picked.append(i); pool.remove(i); cnt += 1
    # phase 2: fill by value
    while len(picked) < 23 and pool:
        pool.sort(key=lambda i: recs[i]["val"], reverse=True)
        picked.append(pool.pop(0))
    picked_recs = [recs[i] for i in picked]
    return recs, picked_recs

out = {}
stars = {}
total_players = 0
total_foreign = 0
for team, players in DATA.items():
    recs, picked = build_squad(players)
    out[team] = {"lg":"CL1","pl":[[r["name"],r["pos"],r["age"],r["val"],r["nat"]] for r in picked]}
    # stars: top3 by value from full squad
    allsorted = sorted(recs, key=lambda r: r["val"], reverse=True)
    stars[team] = [[r["name"],r["pos"],r["age"]] for r in allsorted[:3]]
    total_players += len(recs)
    total_foreign += sum(1 for r in recs if r["nat"]=="FOR")

with open("new_CL1.json","w",encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, separators=(",",":"))

with open("new_CL1_stars.json","w",encoding="utf-8") as f:
    json.dump(stars, f, ensure_ascii=False, separators=(",",":"))

print("teams:", len(DATA))
print("total_players(fetched):", total_players)
print("total_foreign:", total_foreign)
# verify each squad size
for t,p in out.items():
    print(t, len(p["pl"]))
