import type { Exercise } from "./types";

export const EXERCISES: Exercise[] = [
  // Chest
  {
    id: "bench-press", name: "杠铃卧推", primary: "chest", secondary: ["triceps", "shoulders"], equipment: "barbell", stepKg: 2.5,
    cues: ["眼睛在杠正下方，双脚踩实地面", "肩胛骨向后向下收紧，上背贴凳", "杠落到乳头下方附近，小臂保持垂直", "推起时杠微微向脸的方向回"],
    mistakes: ["杠在胸口弹起借力", "手肘向两侧完全打开，肩膀前侧疼", "臀部离开凳面"],
    formCheck: false,
  },
  {
    id: "incline-bench-press", name: "上斜杠铃卧推", primary: "chest", secondary: ["shoulders", "triceps"], equipment: "barbell", stepKg: 2.5,
    cues: ["凳子调到 30 度左右", "肩胛骨收紧，杠落到锁骨下方", "手肘略收，不要和身体成 90 度"],
    mistakes: ["凳子角度太高，变成推肩", "下放过快，没有控制"],
    formCheck: false,
  },
  {
    id: "dumbbell-bench-press", name: "哑铃卧推", primary: "chest", secondary: ["triceps", "shoulders"], equipment: "dumbbell", stepKg: 2,
    cues: ["哑铃放在大腿上，躺下时顺势带到胸前", "下放到胸部两侧，感觉胸口被拉开", "推起时两只哑铃向中间靠拢，但不要相撞"],
    mistakes: ["下放幅度太浅", "推起时肩膀离开凳面向前耸"],
    formCheck: false,
  },
  {
    id: "incline-dumbbell-press", name: "上斜哑铃卧推", primary: "chest", secondary: ["shoulders", "triceps"], equipment: "dumbbell", stepKg: 2,
    cues: ["凳子调到 30 度左右", "哑铃落到上胸两侧，手肘在手腕正下方", "推起到手臂接近伸直，停一下再放"],
    mistakes: ["角度调得太高，主要练到肩", "下放时手腕向后折"],
    formCheck: false,
  },
  {
    id: "machine-chest-press", name: "坐姿推胸机", primary: "chest", secondary: ["triceps", "shoulders"], equipment: "machine", stepKg: 5,
    cues: ["调座椅高度，让把手和胸部中间齐平", "背贴靠垫，肩胛骨收紧", "推出时呼气，回放时慢慢控制"],
    mistakes: ["座椅太低，变成向上推", "推到最后肩膀前移离开靠背"],
    formCheck: false,
  },
  {
    id: "cable-fly", name: "龙门架夹胸", primary: "chest", secondary: ["shoulders"], equipment: "cable", stepKg: 2.5,
    cues: ["前后脚站稳，上身微前倾", "手肘保持微屈，像抱一棵大树", "两手在胸前合拢，挤一下胸再慢慢打开"],
    mistakes: ["手肘不断弯曲伸直，变成推的动作", "重量太大，靠身体晃动拉回来"],
    formCheck: false,
  },
  {
    id: "pec-deck", name: "蝴蝶机夹胸", primary: "chest", secondary: ["shoulders"], equipment: "machine", stepKg: 5,
    cues: ["座椅高度调到把手和胸部齐平", "背贴靠垫，手肘微屈固定", "合拢时停一秒，打开时不要超过身体太多"],
    mistakes: ["打开幅度过大，拉伤肩膀前侧", "耸肩用斜方肌发力"],
    formCheck: false,
  },
  {
    id: "push-up", name: "俯卧撑", primary: "chest", secondary: ["triceps", "shoulders", "core"], equipment: "bodyweight", stepKg: 0,
    cues: ["双手略宽于肩，身体从头到脚一条直线", "收紧腹部和臀部", "胸口下到离地一拳左右再推起"],
    mistakes: ["塌腰或撅屁股", "只做一半幅度", "手肘完全向两侧打开"],
    formCheck: false,
  },
  {
    id: "dips", name: "双杠臂屈伸", primary: "chest", secondary: ["triceps", "shoulders"], equipment: "bodyweight", stepKg: 2.5,
    cues: ["撑起后肩膀下沉，不要耸肩", "上身略前倾，屈肘下放到上臂和地面平行", "推起到手臂伸直"],
    mistakes: ["下放过深，肩膀前侧疼", "身体前后摆动借力"],
    formCheck: false,
  },
  // Back
  {
    id: "deadlift", name: "硬拉", primary: "glutes", secondary: ["hamstrings", "back", "core"], equipment: "barbell", stepKg: 2.5,
    cues: ["杠在脚掌中间上方，小腿贴近杠", "吸气撑紧腹部，背部挺直，腋下夹紧", "腿蹬地把杠拉起，杠贴着腿走", "站直时髋部伸展，不要后仰"],
    mistakes: ["弓背拉起", "臀部先抬起，变成用腰拉", "锁定时过度后仰"],
    formCheck: true,
  },
  {
    id: "barbell-row", name: "杠铃划船", primary: "back", secondary: ["biceps", "shoulders"], equipment: "barbell", stepKg: 2.5,
    cues: ["屈髋上身前倾约 45 度，背部挺直", "把杠拉向肚脐，手肘贴身向后", "顶端停一下，感觉肩胛骨夹紧"],
    mistakes: ["上身越拉越直立，变成耸肩", "用腰甩起杠铃", "弓背"],
    formCheck: false,
  },
  {
    id: "pull-up", name: "引体向上", primary: "back", secondary: ["biceps", "core"], equipment: "bodyweight", stepKg: 2.5,
    cues: ["双手略宽于肩，掌心向前", "先沉肩，再屈肘把胸口拉向杠", "下放到手臂接近伸直"],
    mistakes: ["蹬腿摆动借力", "下巴勉强够杠但幅度很短", "做不了就硬做，可以先用辅助机或弹力带"],
    formCheck: false,
  },
  {
    id: "lat-pulldown", name: "高位下拉", primary: "back", secondary: ["biceps"], equipment: "cable", stepKg: 5,
    cues: ["大腿压紧垫子，握距略宽于肩", "上身微微后倾，把杆拉到上胸", "手肘向下向后，感觉背部发力"],
    mistakes: ["拉到脖子后面", "身体大幅后仰借力", "只用手臂拉"],
    formCheck: false,
  },
  {
    id: "seated-cable-row", name: "坐姿绳索划船", primary: "back", secondary: ["biceps", "shoulders"], equipment: "cable", stepKg: 5,
    cues: ["坐直，膝盖微屈，背部挺直", "把把手拉到肚子，手肘贴身", "回放时手臂伸直，肩胛骨向前展开"],
    mistakes: ["上身前后大幅摇摆", "耸肩拉"],
    formCheck: false,
  },
  {
    id: "dumbbell-row", name: "单臂哑铃划船", primary: "back", secondary: ["biceps", "shoulders"], equipment: "dumbbell", stepKg: 2,
    cues: ["一侧手和膝撑在凳上，背部平直", "把哑铃拉向髋部，手肘贴身", "下放到手臂伸直，感觉背部被拉长"],
    mistakes: ["转动身体把哑铃甩上来", "拉向胸口变成耸肩"],
    formCheck: false,
  },
  {
    id: "machine-row", name: "坐姿划船机", primary: "back", secondary: ["biceps"], equipment: "machine", stepKg: 5,
    cues: ["胸口贴紧靠垫", "手肘向后拉，夹紧肩胛骨", "慢慢回放到手臂伸直"],
    mistakes: ["胸口离开靠垫借力", "幅度太短"],
    formCheck: false,
  },
  {
    id: "straight-arm-pulldown", name: "直臂下压", primary: "back", secondary: ["core"], equipment: "cable", stepKg: 2.5,
    cues: ["屈髋上身略前倾，手臂接近伸直", "用背部把杆压到大腿前", "回放到手臂和头同高"],
    mistakes: ["弯曲手肘变成三头下压", "重量太大，身体上下起伏"],
    formCheck: false,
  },
  {
    id: "back-extension", name: "山羊挺身", primary: "back", secondary: ["glutes", "hamstrings"], equipment: "bodyweight", stepKg: 2.5,
    cues: ["垫子卡在髋骨下方", "背部挺直，以髋为轴下放", "起身到身体成一条直线即可"],
    mistakes: ["起身时过度后仰", "动作太快甩起来"],
    formCheck: false,
  },
  // Shoulders
  {
    id: "overhead-press", name: "杠铃推举", primary: "shoulders", secondary: ["triceps", "core"], equipment: "barbell", stepKg: 2.5,
    cues: ["站立，杠放在锁骨上，握距略宽于肩", "收紧臀部和腹部", "头稍后让，杠直线推过头顶", "顶端手臂伸直，杠在脚掌中间上方"],
    mistakes: ["腰向后仰，变成上斜卧推", "杠绕着脸画弧线向前推", "顶端没有伸直手臂"],
    formCheck: true,
  },
  {
    id: "dumbbell-shoulder-press", name: "坐姿哑铃推举", primary: "shoulders", secondary: ["triceps"], equipment: "dumbbell", stepKg: 2,
    cues: ["凳子靠背调到接近垂直", "哑铃从耳朵两侧推起", "下放到哑铃和耳朵同高"],
    mistakes: ["腰离开靠背向前挺", "下放幅度太浅"],
    formCheck: false,
  },
  {
    id: "machine-shoulder-press", name: "推肩机", primary: "shoulders", secondary: ["triceps"], equipment: "machine", stepKg: 5,
    cues: ["调座椅，让把手在肩膀高度", "背贴靠垫向上推", "下放时慢慢控制，不让配重块碰撞"],
    mistakes: ["座椅太高，幅度太短", "推起时耸肩"],
    formCheck: false,
  },
  {
    id: "lateral-raise", name: "哑铃侧平举", primary: "shoulders", secondary: [], equipment: "dumbbell", stepKg: 1,
    cues: ["上身微前倾，手肘微屈", "像把水往外倒一样，向两侧抬起", "抬到和肩同高就停，慢慢放下"],
    mistakes: ["重量太大，靠身体甩起来", "耸肩，斜方肌酸而肩不酸"],
    formCheck: false,
  },
  {
    id: "cable-lateral-raise", name: "绳索侧平举", primary: "shoulders", secondary: [], equipment: "cable", stepKg: 2.5,
    cues: ["侧身站在龙门架旁，用远侧手握把手", "手肘微屈，向侧面抬到肩高", "下放时保持张力，不让配重落到底"],
    mistakes: ["身体向反方向倾斜借力", "抬得过高变成耸肩"],
    formCheck: false,
  },
  {
    id: "face-pull", name: "绳索面拉", primary: "shoulders", secondary: ["back"], equipment: "cable", stepKg: 2.5,
    cues: ["滑轮调到眼睛高度，用绳索把手", "把绳子拉向额头，两手向两侧分开", "顶端手肘高于手腕，肩膀向外转"],
    mistakes: ["拉向下巴，变成划船", "身体后仰借力"],
    formCheck: false,
  },
  {
    id: "reverse-pec-deck", name: "反向飞鸟机", primary: "shoulders", secondary: ["back"], equipment: "machine", stepKg: 5,
    cues: ["面向机器坐，胸口贴垫", "手臂微屈，向两侧向后打开", "感觉肩膀后侧发力，慢慢收回"],
    mistakes: ["夹肩胛骨代替肩后束发力", "重量太大，动作变快变短"],
    formCheck: false,
  },
  // Biceps
  {
    id: "barbell-curl", name: "杠铃弯举", primary: "biceps", secondary: [], equipment: "barbell", stepKg: 2.5,
    cues: ["站直，手肘贴在身体两侧", "只动小臂，把杠举到胸前", "慢慢放到手臂伸直"],
    mistakes: ["身体后仰甩起杠铃", "手肘向前移动"],
    formCheck: false,
  },
  {
    id: "dumbbell-curl", name: "哑铃弯举", primary: "biceps", secondary: [], equipment: "dumbbell", stepKg: 2,
    cues: ["手肘固定在身体两侧", "举起时掌心逐渐转向上", "顶端挤一下，慢慢放下"],
    mistakes: ["借助肩膀和身体摆动", "放下只放一半"],
    formCheck: false,
  },
  {
    id: "hammer-curl", name: "锤式弯举", primary: "biceps", secondary: [], equipment: "dumbbell", stepKg: 2,
    cues: ["掌心相对握哑铃，像握锤子", "手肘固定，举到哑铃接近肩膀", "慢慢放下到手臂伸直"],
    mistakes: ["手肘前后晃动", "速度太快没有控制"],
    formCheck: false,
  },
  {
    id: "cable-curl", name: "绳索弯举", primary: "biceps", secondary: [], equipment: "cable", stepKg: 2.5,
    cues: ["站在滑轮前，手肘贴身", "弯举到小臂接近垂直", "放下时保持张力"],
    mistakes: ["身体前后摆动", "手肘离开身体向前"],
    formCheck: false,
  },
  // Triceps
  {
    id: "triceps-pushdown", name: "绳索下压", primary: "triceps", secondary: [], equipment: "cable", stepKg: 2.5,
    cues: ["手肘贴在身体两侧不动", "向下压到手臂伸直，停一下", "回放到小臂和地面平行"],
    mistakes: ["手肘向前抬起，用肩膀压", "身体前倾压上去"],
    formCheck: false,
  },
  {
    id: "overhead-triceps-extension", name: "绳索过头臂屈伸", primary: "triceps", secondary: [], equipment: "cable", stepKg: 2.5,
    cues: ["背对滑轮，绳索从头后拉起", "上臂靠近耳朵固定", "向前上方伸直手臂，再慢慢弯回"],
    mistakes: ["手肘向两侧张开", "腰向前挺借力"],
    formCheck: false,
  },
  {
    id: "skull-crusher", name: "仰卧臂屈伸", primary: "triceps", secondary: [], equipment: "barbell", stepKg: 2.5,
    cues: ["躺在凳上，用曲杠，上臂略向头部倾斜", "只弯手肘，把杠放到额头上方", "伸直手臂推回"],
    mistakes: ["手肘向两侧张开", "上臂前后移动变成推举"],
    formCheck: false,
  },
  {
    id: "close-grip-bench-press", name: "窄距卧推", primary: "triceps", secondary: ["chest", "shoulders"], equipment: "barbell", stepKg: 2.5,
    cues: ["握距与肩同宽", "下放时手肘贴近身体", "杠落到胸口下方再推起"],
    mistakes: ["握得太窄，手腕疼", "手肘向外张开"],
    formCheck: false,
  },
  // Quads
  {
    id: "squat", name: "杠铃深蹲", primary: "quads", secondary: ["glutes", "hamstrings", "core"], equipment: "barbell", stepKg: 2.5,
    cues: ["杠放在上背斜方肌上，双脚与肩同宽，脚尖稍外八", "吸气撑紧腹部，屈髋屈膝同时下蹲", "膝盖朝脚尖方向，蹲到大腿至少与地面平行", "脚掌全脚着地向上站起"],
    mistakes: ["膝盖向内扣", "脚跟离地或重心跑到脚尖", "蹲不够深，或底部弓背"],
    formCheck: true,
  },
  {
    id: "goblet-squat", name: "高脚杯深蹲", primary: "quads", secondary: ["glutes", "core"], equipment: "dumbbell", stepKg: 2,
    cues: ["双手捧住哑铃一端贴在胸前", "上身挺直，向下蹲到手肘碰到膝盖内侧", "脚跟踩实站起"],
    mistakes: ["上身前倾，哑铃离开胸口", "膝盖内扣"],
    formCheck: false,
  },
  {
    id: "leg-press", name: "腿举", primary: "quads", secondary: ["glutes"], equipment: "machine", stepKg: 5,
    cues: ["双脚与肩同宽踩在踏板中间", "下放到膝盖约 90 度，臀部不离开靠垫", "蹬起时膝盖不要完全锁死"],
    mistakes: ["下放太深，臀部卷起离开靠垫", "膝盖内扣", "顶端膝盖锁死"],
    formCheck: false,
  },
  {
    id: "hack-squat", name: "哈克深蹲", primary: "quads", secondary: ["glutes"], equipment: "machine", stepKg: 5,
    cues: ["背和肩贴紧靠垫，双脚与肩同宽", "下蹲到大腿与踏板平行或更低", "全脚掌发力推起"],
    mistakes: ["脚跟离开踏板", "只蹲一半"],
    formCheck: false,
  },
  {
    id: "leg-extension", name: "腿屈伸", primary: "quads", secondary: [], equipment: "machine", stepKg: 5,
    cues: ["膝盖对准机器转轴，垫子压在脚踝上方", "伸直小腿，顶端停一秒", "慢慢放下"],
    mistakes: ["甩起重量，臀部离开座椅", "下放太快"],
    formCheck: false,
  },
  {
    id: "sissy-squat", name: "西西里深蹲", primary: "quads", secondary: ["core"], equipment: "bodyweight", stepKg: 0,
    cues: ["一只手扶住架子或凳子，双脚与髋同宽", "踮起脚跟，膝盖向前顶，上身向后倒，肩、髋、膝保持一条直线", "下到大腿前侧拉紧为止，再用大腿把身体推回来"],
    mistakes: ["屁股向后坐，变成普通深蹲", "下得太深太快，膝盖前侧疼", "不扶东西，站不稳"],
    formCheck: false,
  },
  {
    id: "bulgarian-split-squat", name: "保加利亚分腿蹲", primary: "quads", secondary: ["glutes"], equipment: "dumbbell", stepKg: 2,
    cues: ["后脚脚背放在凳上，前脚向前一大步", "身体垂直下蹲，后膝接近地面", "前脚全脚掌发力站起"],
    mistakes: ["前脚离凳太近，膝盖过度前移", "身体左右晃"],
    formCheck: false,
  },
  {
    id: "walking-lunge", name: "哑铃箭步走", primary: "quads", secondary: ["glutes", "hamstrings"], equipment: "dumbbell", stepKg: 2,
    cues: ["双手持哑铃，向前跨一大步", "下蹲到后膝接近地面", "前脚蹬地站起，换另一条腿向前"],
    mistakes: ["步子太小，膝盖压力大", "上身前倾太多"],
    formCheck: false,
  },
  // Hamstrings
  {
    id: "romanian-deadlift", name: "罗马尼亚硬拉", primary: "hamstrings", secondary: ["glutes", "back"], equipment: "barbell", stepKg: 2.5,
    cues: ["站立握杠，膝盖微屈后保持不动", "臀部向后推，杠贴着大腿下滑", "感觉大腿后侧拉紧就停，通常在膝盖下方", "夹臀把髋向前推回站直"],
    mistakes: ["弓背去够更低的位置", "膝盖越弯越多，变成深蹲", "杠离开腿太远"],
    formCheck: false,
  },
  {
    id: "lying-leg-curl", name: "俯卧腿弯举", primary: "hamstrings", secondary: ["calves"], equipment: "machine", stepKg: 5,
    cues: ["趴下，膝盖在垫子边缘外，对准转轴", "把垫子勾向臀部", "慢慢放下到腿接近伸直"],
    mistakes: ["臀部翘起借力", "下放太快"],
    formCheck: false,
  },
  {
    id: "seated-leg-curl", name: "坐姿腿弯举", primary: "hamstrings", secondary: [], equipment: "machine", stepKg: 5,
    cues: ["膝盖对准转轴，压好大腿上的挡板", "向下向后勾腿到最大幅度", "慢慢回放"],
    mistakes: ["大腿挡板没压紧，身体跟着动", "幅度太短"],
    formCheck: false,
  },
  // Glutes
  {
    id: "hip-thrust", name: "杠铃臀推", primary: "glutes", secondary: ["hamstrings"], equipment: "barbell", stepKg: 2.5,
    cues: ["上背靠在凳边，杠铃加护垫放在髋部", "双脚踩地，小腿在顶端时接近垂直", "夹臀把髋推到身体成一条直线，下巴微收"],
    mistakes: ["顶端腰部过度后仰", "脚离身体太远，大腿后侧抢活"],
    formCheck: false,
  },
  {
    id: "hip-abduction", name: "坐姿髋外展", primary: "glutes", secondary: [], equipment: "machine", stepKg: 5,
    cues: ["坐稳，垫子贴在膝盖外侧", "向外推开到最大幅度，停一下", "慢慢合拢，不让配重落下"],
    mistakes: ["动作太快，用惯性开合", "幅度太短"],
    formCheck: false,
  },
  {
    id: "side-lying-hip-abduction", name: "侧卧抬腿", primary: "glutes", secondary: [], equipment: "bodyweight", stepKg: 0,
    cues: ["侧躺，身体从头到脚一条直线，下面的手臂撑住上身", "上面的腿伸直向上抬，脚尖朝前，不要朝天", "抬到髋部外侧收紧，停一下再慢慢放下"],
    mistakes: ["身体向后倒，变成大腿前侧发力", "用甩的，抬得很高但臀部没感觉"],
    formCheck: false,
  },
  // Calves
  {
    id: "standing-calf-raise", name: "站姿提踵", primary: "calves", secondary: [], equipment: "machine", stepKg: 5,
    cues: ["前脚掌踩在踏板边缘", "脚跟尽量下沉，感觉小腿拉伸", "踮到最高处停一秒"],
    mistakes: ["弹跳式快速上下", "膝盖弯曲借力"],
    formCheck: false,
  },
  {
    id: "seated-calf-raise", name: "坐姿提踵", primary: "calves", secondary: [], equipment: "machine", stepKg: 5,
    cues: ["垫子压在膝盖上方，前脚掌踩踏板", "脚跟下沉到底再踮起", "顶端停一秒"],
    mistakes: ["幅度太短", "速度太快"],
    formCheck: false,
  },
  // Core
  {
    id: "hanging-knee-raise", name: "悬垂举腿", primary: "core", secondary: [], equipment: "bodyweight", stepKg: 0,
    cues: ["双手握杠悬垂，肩膀微收", "卷起骨盆，把膝盖抬向胸口", "慢慢放下，不要摆动"],
    mistakes: ["身体前后荡秋千", "只抬大腿，骨盆不卷"],
    formCheck: false,
  },
  {
    id: "cable-crunch", name: "跪姿绳索卷腹", primary: "core", secondary: [], equipment: "cable", stepKg: 2.5,
    cues: ["跪在滑轮前，双手握绳放在头两侧", "臀部不动，卷腹把胸口带向大腿", "慢慢回到起始位置"],
    mistakes: ["臀部往后坐，用体重压", "用手臂拉"],
    formCheck: false,
  },
  {
    id: "dead-bug", name: "死虫", primary: "core", secondary: [], equipment: "bodyweight", stepKg: 0,
    cues: ["仰卧，手臂朝天，髋膝 90 度", "下背压紧地面", "对侧手脚同时慢慢伸远，再收回换边"],
    mistakes: ["下背离开地面", "动作太快"],
    formCheck: false,
  },
  {
    id: "ab-wheel", name: "健腹轮", primary: "core", secondary: ["shoulders"], equipment: "bodyweight", stepKg: 0,
    cues: ["跪姿，收紧腹部和臀部", "向前推到能控制的最远处", "用腹部把轮子拉回"],
    mistakes: ["塌腰，下背疼", "推得太远收不回来"],
    formCheck: false,
  },
  {
    id: "pallof-press", name: "绳索抗旋转", primary: "core", secondary: [], equipment: "cable", stepKg: 2.5,
    cues: ["侧对滑轮站，把手握在胸前", "向前推直手臂，身体不被拉转", "停两秒再收回"],
    mistakes: ["身体跟着绳子转", "重量太大，只能耸肩扛住"],
    formCheck: false,
  },
];

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

export function exercise(id: string): Exercise {
  const e = BY_ID.get(id);
  if (!e) throw new Error(`Unknown exercise "${id}"`);
  return e;
}

// Lifts that train the same movement and can stand in for one another when the equipment is taken.
// Sharing a main muscle is not enough: a deadlift and a hip abduction machine both train the glutes.
const KINDS: string[][] = [
  ["bench-press", "incline-bench-press", "dumbbell-bench-press", "incline-dumbbell-press", "machine-chest-press", "push-up", "dips"],
  ["cable-fly", "pec-deck"],
  ["deadlift", "romanian-deadlift", "back-extension", "hip-thrust"],
  ["barbell-row", "seated-cable-row", "dumbbell-row", "machine-row"],
  ["pull-up", "lat-pulldown", "straight-arm-pulldown"],
  ["overhead-press", "dumbbell-shoulder-press", "machine-shoulder-press"],
  ["lateral-raise", "cable-lateral-raise"],
  ["face-pull", "reverse-pec-deck"],
  ["barbell-curl", "dumbbell-curl", "hammer-curl", "cable-curl"],
  ["triceps-pushdown", "overhead-triceps-extension", "skull-crusher", "close-grip-bench-press"],
  ["squat", "goblet-squat", "leg-press", "hack-squat", "bulgarian-split-squat", "walking-lunge"],
  ["lying-leg-curl", "seated-leg-curl"],
  ["standing-calf-raise", "seated-calf-raise"],
  ["leg-extension", "sissy-squat"],
  ["hip-abduction", "side-lying-hip-abduction"],
  ["hanging-knee-raise", "cable-crunch", "dead-bug", "ab-wheel", "pallof-press"],
];

/** The lifts that can replace this one, closest kind only. Empty for a lift that is one of a kind. */
export function alternatives(id: string): Exercise[] {
  exercise(id);
  const kind = KINDS.find((k) => k.includes(id)) ?? [];
  return kind.filter((other) => other !== id).map(exercise);
}
