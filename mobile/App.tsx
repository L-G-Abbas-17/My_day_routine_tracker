import React, { useEffect, useMemo, useState } from "react";
import { Alert, Image, Modal, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";

type Task = { id:string; title:string; createdAt:string; completed:boolean; completedAt?:string };
type ActivityCard = { id:string; title:string; createdAt:string; system?:boolean };
type ActivityEntry = { id:string; cardId:string; title:string; note?:string; createdAt:string };
type Selfie = { id:string; title:string; note:string; createdAt:string; imageUri:string };
type Data = { version:2; tasks:Task[]; cards:ActivityCard[]; entries:ActivityEntry[]; selfies:Selfie[] };
type HistoryItem = { id:string; at:string; title:string; detail:string; kind:string; imageUri?:string };
const DEFAULT_CARDS:ActivityCard[] = [
  {id:"daily-task",title:"Daily Task",createdAt:new Date(0).toISOString(),system:true},
  {id:"selfie-pick",title:"Selfie Pick",createdAt:new Date(0).toISOString(),system:true}
];
const EMPTY:Data = {version:2,tasks:[],cards:DEFAULT_CARDS,entries:[],selfies:[]};
const POINTER_KEY = "myday.folder.uri.v2";
const DATA_FILE = "myday-life-data-v2.json";
const C = {bg:"#0b1020",panel:"#151f33",panel2:"#1b2942",line:"#2b3a55",text:"#edf3ff",muted:"#9aa9c2",green:"#43d49a",blue:"#80aaff",red:"#ff8993"};
const id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const stamp=()=>new Date().toISOString();
const todayKey=()=>new Date().toDateString();

export default function App(){
  const [data,setData]=useState<Data>(EMPTY);
  const [folder,setFolder]=useState("");
  const [tab,setTab]=useState<"Home"|"Activity"|"History">("Home");
  const [menuOpen,setMenuOpen]=useState(false);
  const [taskText,setTaskText]=useState("");
  const [newCardText,setNewCardText]=useState("");
  const [noteByCard,setNoteByCard]=useState<Record<string,string>>({});
  const [selfieTitle,setSelfieTitle]=useState("");
  const [selfieNote,setSelfieNote]=useState("");
  const [busy,setBusy]=useState(false);

  useEffect(()=>{(async()=>{
    try{
      const saved=await AsyncStorage.getItem(POINTER_KEY);
      if(saved){setFolder(saved);const uri=await findDataFile(saved);if(uri){const parsed=JSON.parse(await FileSystem.readAsStringAsync(uri));if(parsed?.version===2)setData({...EMPTY,...parsed,cards:parsed.cards?.length?parsed.cards:DEFAULT_CARDS});}}
    }catch{ /* Keep a clean in-memory start if the folder is unavailable. */ }
  })();},[]);

  async function findDataFile(dir:string):Promise<string>{
    const files=await FileSystem.StorageAccessFramework.readDirectoryAsync(dir);
    const found=files.find((u:string)=>decodeURIComponent(u).endsWith("/"+DATA_FILE));
    return found||await FileSystem.StorageAccessFramework.createFileAsync(dir,DATA_FILE,"application/json");
  }
  async function persist(next:Data):Promise<boolean>{
    if(!folder){Alert.alert("Connect folder first","Open Menu and connect your MYDAY folder. All records are saved in that folder.");return false;}
    try{const uri=await findDataFile(folder);await FileSystem.writeAsStringAsync(uri,JSON.stringify(next,null,2));setData(next);return true;}
    catch{Alert.alert("Save failed","MYDAY couldn't save to this folder. Please reconnect it from the menu.");return false;}
  }
  async function connectFolder(){
    try{
      const result=await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if(!result.granted)return;
      setBusy(true);
      const uri=await findDataFile(result.directoryUri);
      let loaded:Data=EMPTY;
      try{const parsed=JSON.parse(await FileSystem.readAsStringAsync(uri));if(parsed?.version===2)loaded={...EMPTY,...parsed,cards:parsed.cards?.length?parsed.cards:DEFAULT_CARDS};}catch{}
      await AsyncStorage.setItem(POINTER_KEY,result.directoryUri);
      setFolder(result.directoryUri);setData(loaded);
      await FileSystem.writeAsStringAsync(uri,JSON.stringify(loaded,null,2));
      setMenuOpen(false);
      Alert.alert("Folder connected","MYDAY will save tasks, activity history, selfies and notes in this folder.");
    }catch{Alert.alert("Folder error","Unable to connect this folder. Please try again.");}
    finally{setBusy(false);}
  }
  async function addTask(){
    if(!taskText.trim())return;
    if(await persist({...data,tasks:[{id:id(),title:taskText.trim(),createdAt:stamp(),completed:false},...data.tasks]}))setTaskText("");
  }
  async function toggleTask(task:Task){
    const now=stamp();
    await persist({...data,tasks:data.tasks.map(t=>t.id===task.id?{...t,completed:!t.completed,completedAt:!t.completed?now:undefined}:t)});
  }
  async function addCard(){
    if(!newCardText.trim())return;
    const card={id:id(),title:newCardText.trim(),createdAt:stamp()};
    if(await persist({...data,cards:[...data.cards,card]}))setNewCardText("");
  }
  async function logCard(card:ActivityCard){
    const note=noteByCard[card.id]?.trim()||"";
    if(!await persist({...data,entries:[{id:id(),cardId:card.id,title:card.title,note,createdAt:stamp()},...data.entries]}))return;
    setNoteByCard(v=>({...v,[card.id]:""}));
    Alert.alert("Activity saved",card.title+" added to your history.");
  }
  async function takeSelfie(){
    if(!folder){Alert.alert("Connect folder first","Open the menu and connect your MYDAY folder before saving a selfie.");return;}
    const permission=await ImagePicker.requestCameraPermissionsAsync();
    if(!permission.granted){Alert.alert("Camera permission","Allow camera access to take a selfie.");return;}
    const result=await ImagePicker.launchCameraAsync({mediaTypes:["images"],cameraType:ImagePicker.CameraType.front,quality:0.8});
    if(result.canceled)return;
    try{
      const asset=result.assets[0];
      const base64=await FileSystem.readAsStringAsync(asset.uri,{encoding:FileSystem.EncodingType.Base64});
      const fileName="selfie-"+Date.now()+".jpg";
      const photoUri=await FileSystem.StorageAccessFramework.createFileAsync(folder,fileName,"image/jpeg");
      await FileSystem.writeAsStringAsync(photoUri,base64,{encoding:FileSystem.EncodingType.Base64});
      const selfie:Selfie={id:id(),title:selfieTitle.trim()||"My selfie",note:selfieNote.trim(),createdAt:stamp(),imageUri:photoUri};
      if(!await persist({...data,selfies:[selfie,...data.selfies]}))return;
      setSelfieTitle("");setSelfieNote("");
      Alert.alert("Selfie saved","Photo and notes saved in your connected folder.");
    }catch{Alert.alert("Couldn't save selfie","Please try again or reconnect your folder.");}
  }

  const todayTasks=data.tasks.filter(t=>new Date(t.createdAt).toDateString()===todayKey());
  const completedToday=todayTasks.filter(t=>t.completed).length;
  const score=todayTasks.length?Math.round(completedToday/todayTasks.length*100):0;
  const history=useMemo<HistoryItem[]>(()=>[
    ...data.tasks.map(t=>({id:"task-"+t.id,at:t.completedAt||t.createdAt,title:t.title,detail:t.completed?"Task completed":"Task added",kind:"Task"})),
    ...data.entries.map(e=>({id:"entry-"+e.id,at:e.createdAt,title:e.title,detail:e.note||"Activity recorded",kind:"Activity"})),
    ...data.selfies.map(m=>({id:"selfie-"+m.id,at:m.createdAt,title:m.title,detail:m.note||"Selfie saved",kind:"Selfie",imageUri:m.imageUri}))
  ].sort((a,b)=>new Date(b.at).getTime()-new Date(a.at).getTime()),[data]);
  const Card=({children}:{children:React.ReactNode})=><View style={s.card}>{children}</View>;
  const Btn=({label,onPress,secondary=false,disabled=false}:{label:string;onPress:()=>void;secondary?:boolean;disabled?:boolean})=><TouchableOpacity disabled={disabled} onPress={onPress} style={[s.btn,secondary&&s.btnSecondary,disabled&&{opacity:0.5}]}><Text style={s.btnText}>{label}</Text></TouchableOpacity>;
  const Field=({value,onChangeText,placeholder,multiline=false}:{value:string;onChangeText:(v:string)=>void;placeholder:string;multiline?:boolean})=><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={C.muted} multiline={multiline} textAlignVertical={multiline?"top":"center"} style={[s.input,multiline&&s.multiline]}/>;

  return <SafeAreaView style={s.safe}>
    <StatusBar barStyle="light-content" backgroundColor={C.bg}/>
    <View style={s.header}>
      <View><Text style={s.brand}>MYDAY</Text><Text style={s.muted}>Your day. Your progress.</Text></View>
      <TouchableOpacity style={s.menuButton} onPress={()=>setMenuOpen(true)}><Text style={s.menuText}>☰  Menu</Text></TouchableOpacity>
    </View>
    <View style={s.tabs}>{(["Home","Activity","History"] as const).map(t=><TouchableOpacity key={t} onPress={()=>setTab(t)} style={[s.tab,tab===t&&s.tabActive]}><Text style={[s.tabText,tab===t&&{color:C.green}]}>{t}</Text></TouchableOpacity>)}</View>
    <ScrollView contentContainerStyle={s.content}>
      {tab==="Home"&&<>
        <Card><Text style={s.eyebrow}>TODAY'S PERFORMANCE</Text><View style={s.scoreRow}><Text style={s.score}>{score}<Text style={s.scoreSmall}> / 100</Text></Text><Text style={s.scoreCaption}>Daily task score</Text></View><View style={s.track}><View style={[s.fill,{width:score+"%"}]}/></View><Text style={s.muted}>{completedToday} completed out of {todayTasks.length} tasks added today</Text></Card>
        <View style={s.metricGrid}><View style={s.metricBox}><Text style={s.metric}>{todayTasks.length}</Text><Text style={s.muted}>Today's tasks</Text></View><View style={s.metricBox}><Text style={s.metric}>{data.entries.filter(e=>new Date(e.createdAt).toDateString()===todayKey()).length}</Text><Text style={s.muted}>Activities</Text></View><View style={s.metricBox}><Text style={s.metric}>{data.selfies.filter(m=>new Date(m.createdAt).toDateString()===todayKey()).length}</Text><Text style={s.muted}>Selfies</Text></View></View>
        <Card><Text style={s.heading}>Today's task progress</Text>{todayTasks.length===0?<Text style={s.muted}>Innum task add pannala. Activity tab-la Daily Task card use pannu.</Text>:todayTasks.slice(0,5).map(t=><TouchableOpacity key={t.id} onPress={()=>toggleTask(t)} style={s.taskRow}><Text style={[s.taskText,t.completed&&s.doneText]}>{t.completed?"☑":"◯"}  {t.title}</Text><Text style={s.muted}>{t.completed?"Done":"Pending"}</Text></TouchableOpacity>)}</Card>
        <Card><Text style={s.heading}>Recent activity</Text>{history.slice(0,4).length===0?<Text style={s.muted}>Un activity inga show aagum.</Text>:history.slice(0,4).map(item=><View key={item.id} style={s.historyRow}><Text style={s.historyTitle}>{item.title}</Text><Text style={s.muted}>{item.kind} · {new Date(item.at).toLocaleString()}</Text></View>)}</Card>
      </>}
      {tab==="Activity"&&<>
        <Text style={s.sectionTitle}>Your activity cards</Text>
        {data.cards.map(card=><Card key={card.id}>
          <View style={s.cardTitleRow}><Text style={s.heading}>{card.title==="Daily Task"?"☑  ":card.title==="Selfie Pick"?"📸  ":"✦  "}{card.title}</Text>{card.system&&<Text style={s.tag}>DEFAULT</Text>}</View>
          {card.id==="daily-task"?<>
            <Field value={taskText} onChangeText={setTaskText} placeholder="Add a task for today..."/>
            <Btn label="＋ Add task" onPress={addTask}/>
            {data.tasks.slice(0,8).map(t=><TouchableOpacity key={t.id} onPress={()=>toggleTask(t)} style={s.taskRow}><Text style={[s.taskText,t.completed&&s.doneText]}>{t.completed?"☑":"◯"}  {t.title}</Text><Text style={s.muted}>{t.completed?"Done":"Pending"}</Text></TouchableOpacity>)}
            {data.tasks.length===0&&<Text style={s.muted}>Your daily tasks will appear here.</Text>}
          </>:card.id==="selfie-pick"?<>
            <Field value={selfieTitle} onChangeText={setSelfieTitle} placeholder="Selfie title (optional)"/>
            <Field value={selfieNote} onChangeText={setSelfieNote} placeholder="Write notes about this moment..." multiline/>
            <Btn label="📸 Open camera & take selfie" onPress={takeSelfie} disabled={busy}/>
            {!folder&&<Text style={s.warning}>Connect a folder from Menu before saving selfies.</Text>}
          </>:<>
            <Field value={noteByCard[card.id]||""} onChangeText={v=>setNoteByCard(old=>({...old,[card.id]:v}))} placeholder={"What did you do in "+card.title+"? (optional)"}/>
            <Btn label="＋ Log this activity" onPress={()=>logCard(card)}/>
          </>}
        </Card>)}
        <Card><Text style={s.heading}>＋ Add new activity card</Text><Field value={newCardText} onChangeText={setNewCardText} placeholder="e.g. Gym, Reading, Coding..."/><Btn label="Create activity card" onPress={addCard}/></Card>
      </>}
      {tab==="History"&&<>
        <Text style={s.sectionTitle}>Your history</Text><Text style={s.muted}>Tasks, activity logs, selfies and notes — newest first.</Text>
        {history.length===0?<Card><Text style={s.heading}>No history yet</Text><Text style={s.muted}>Nee task, activity illa selfie save pannumbothu inga automatically varum.</Text></Card>:history.map(item=><Card key={item.id}>
          <View style={s.cardTitleRow}><Text style={s.heading}>{item.title}</Text><Text style={s.tag}>{item.kind.toUpperCase()}</Text></View>
          <Text style={s.muted}>{new Date(item.at).toLocaleString()}</Text>
          <Text style={s.bodyText}>{item.detail}</Text>
          {item.imageUri&&<Image source={{uri:item.imageUri}} style={s.photo}/>}
        </Card>)}
      </>}
    </ScrollView>
    <View style={s.footer}><Text style={s.footerText}>{folder?"Folder connected · Data saved locally in your folder":"Connect a folder from Menu to keep your data safe"}</Text></View>
    <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={()=>setMenuOpen(false)}>
      <TouchableOpacity style={s.modalShade} activeOpacity={1} onPress={()=>setMenuOpen(false)}>
        <TouchableOpacity activeOpacity={1} style={s.menuPanel} onPress={()=>{}}>
          <View style={s.cardTitleRow}><Text style={s.heading}>MYDAY Menu</Text><TouchableOpacity onPress={()=>setMenuOpen(false)}><Text style={s.close}>✕</Text></TouchableOpacity></View>
          <Text style={s.muted}>DATA STORAGE</Text>
          <Text style={s.bodyText}>{folder?"A folder is connected. Your records are saved there.":"No folder connected. Connect one to save your records permanently."}</Text>
          <Btn label={busy?"Connecting...":folder?"Change connected folder":"Connect folder"} onPress={connectFolder} disabled={busy}/>
          <Text style={s.smallNote}>Tasks, activity logs, selfies and notes are stored in myday-life-data-v2.json and photo files inside the selected folder.</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  </SafeAreaView>;
}

const s=StyleSheet.create({
 safe:{flex:1,backgroundColor:C.bg},header:{paddingHorizontal:18,paddingTop:12,paddingBottom:14,flexDirection:"row",justifyContent:"space-between",alignItems:"center"},brand:{fontSize:25,fontWeight:"900",letterSpacing:3,color:C.text},muted:{color:C.muted,fontSize:12,marginTop:3},menuButton:{backgroundColor:C.panel2,borderColor:C.line,borderWidth:1,paddingHorizontal:14,paddingVertical:10,borderRadius:11},menuText:{color:C.text,fontWeight:"700",fontSize:12},tabs:{flexDirection:"row",paddingHorizontal:12,gap:6,borderBottomWidth:1,borderColor:C.line},tab:{flex:1,paddingVertical:13,alignItems:"center"},tabActive:{borderBottomWidth:2,borderColor:C.green},tabText:{color:C.muted,fontSize:13,fontWeight:"800"},content:{padding:14,gap:12,paddingBottom:30},card:{backgroundColor:C.panel,borderRadius:17,borderWidth:1,borderColor:C.line,padding:16,gap:11},eyebrow:{color:C.green,fontSize:10,fontWeight:"900",letterSpacing:2},scoreRow:{flexDirection:"row",alignItems:"baseline",justifyContent:"space-between"},score:{fontSize:48,fontWeight:"900",color:C.text},scoreSmall:{fontSize:17,color:C.muted,fontWeight:"500"},scoreCaption:{color:C.muted,fontSize:12},track:{height:9,backgroundColor:C.line,borderRadius:20,overflow:"hidden"},fill:{height:9,backgroundColor:C.green},metricGrid:{flexDirection:"row",gap:9},metricBox:{flex:1,backgroundColor:C.panel,borderWidth:1,borderColor:C.line,borderRadius:14,padding:13,alignItems:"center"},metric:{color:C.text,fontSize:22,fontWeight:"900"},heading:{color:C.text,fontWeight:"800",fontSize:16,flexShrink:1},sectionTitle:{color:C.text,fontWeight:"900",fontSize:20},input:{backgroundColor:C.bg,borderColor:C.line,borderWidth:1,borderRadius:11,padding:12,color:C.text,minHeight:46},multiline:{minHeight:84},btn:{backgroundColor:C.green,padding:13,borderRadius:11,alignItems:"center"},btnSecondary:{backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},btnText:{color:C.text,fontWeight:"800",fontSize:13},taskRow:{paddingVertical:10,borderTopWidth:1,borderColor:C.line,flexDirection:"row",justifyContent:"space-between",gap:8,alignItems:"center"},taskText:{color:C.text,fontSize:14,flex:1},doneText:{color:C.green,textDecorationLine:"line-through"},historyRow:{paddingVertical:9,borderTopWidth:1,borderColor:C.line},historyTitle:{color:C.text,fontWeight:"700",fontSize:14},bodyText:{color:C.text,fontSize:13,lineHeight:19},cardTitleRow:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8},tag:{color:C.green,fontSize:9,fontWeight:"900",letterSpacing:1,backgroundColor:"#164b3b",paddingHorizontal:8,paddingVertical:5,borderRadius:20,overflow:"hidden"},warning:{color:C.red,fontSize:11},photo:{width:"100%",height:250,borderRadius:12,backgroundColor:C.panel2},footer:{padding:9,alignItems:"center",borderTopWidth:1,borderColor:C.line},footerText:{color:C.muted,fontSize:10},modalShade:{flex:1,backgroundColor:"#0009",justifyContent:"flex-start",alignItems:"flex-end",paddingTop:58,paddingHorizontal:14},menuPanel:{width:"88%",maxWidth:360,backgroundColor:C.panel,borderRadius:17,borderWidth:1,borderColor:C.line,padding:17,gap:14},close:{color:C.muted,fontSize:20,paddingHorizontal:5},smallNote:{color:C.muted,fontSize:10,lineHeight:16}
});
