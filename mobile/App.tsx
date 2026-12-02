import React, { useEffect, useMemo, useState } from "react";
import { Alert, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View, Image, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";

type Activity = { id:string; title:string; category:string; startedAt:string; endedAt?:string; note?:string; latitude?:number; longitude?:number };
type Plan = { id:string; title:string; dueAt:string; done:boolean };
type Memory = { id:string; title:string; note:string; createdAt:string; imageUri?:string; place?:string };
type Data = { activities:Activity[]; plans:Plan[]; memories:Memory[]; journal:string; selectedFolder?:string };
const EMPTY:Data = { activities:[], plans:[], memories:[], journal:"" };
const POINTER_KEY = "myday.folder.uri.v1";
const DATA_FILE = "myday-data.json";
const C = { bg:"#0b1020", panel:"#151f33", panel2:"#1b2942", line:"#2b3a55", text:"#edf3ff", muted:"#9aa9c2", green:"#43d49a", blue:"#80aaff", red:"#ff8993" };

function id(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function stamp(){ return new Date().toISOString(); }
function dateLabel(){ return new Date().toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric"}); }

export default function App(){
  const [data,setData] = useState<Data>(EMPTY);
  const [folder,setFolder] = useState<string>("");
  const [tab,setTab] = useState<"Today"|"Timeline"|"Planner"|"Memories">("Today");
  const [activity,setActivity] = useState("");
  const [category,setCategory] = useState("Personal");
  const [plan,setPlan] = useState("");
  const [memoryTitle,setMemoryTitle] = useState("");
  const [journal,setJournal] = useState("");
  const [busy,setBusy] = useState(false);
  const [activeId,setActiveId] = useState<string|undefined>();

  useEffect(()=>{ (async()=>{
    const savedFolder = await AsyncStorage.getItem(POINTER_KEY);
    if(savedFolder){ setFolder(savedFolder); try { const uri = await findOrCreateDataFile(savedFolder); const raw=await FileSystem.readAsStringAsync(uri); const parsed=JSON.parse(raw) as Data; setData(parsed); setJournal(parsed.journal||""); } catch { setData(EMPTY); } }
  })(); },[]);

  async function findOrCreateDataFile(dir:string){
    const entries = await FileSystem.StorageAccessFramework.readDirectoryAsync(dir);
    const found = entries.find((u:string)=>u.endsWith("/"+DATA_FILE) || u.endsWith("%2F"+DATA_FILE));
    if(found) return found;
    return FileSystem.StorageAccessFramework.createFileAsync(dir,DATA_FILE,"application/json");
  }
  async function persist(next:Data){
    setData(next);
    if(!folder) return;
    try{
      const fileUri = await findOrCreateDataFile(folder);
      await FileSystem.writeAsStringAsync(fileUri,JSON.stringify({...next,selectedFolder:undefined},null,2));
    }catch(e){ Alert.alert("Save failed","MYDAY couldn't write to the selected folder. Please reconnect the folder in Settings."); }
  }
  async function chooseFolder(){
    try{
      const result = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if(!result.granted) return;
      setBusy(true);
      const dir=result.directoryUri;
      await AsyncStorage.setItem(POINTER_KEY,dir);
      setFolder(dir);
      const uri=await findOrCreateDataFile(dir);
      let loaded=EMPTY;
      try{ loaded=JSON.parse(await FileSystem.readAsStringAsync(uri)) as Data; }catch{}
      setData(loaded); setJournal(loaded.journal||"");
      await FileSystem.writeAsStringAsync(uri,JSON.stringify(loaded,null,2));
      Alert.alert("Folder connected","MYDAY data will be saved in this folder as myday-data.json. Photo files are saved beside it.");
    }catch{ Alert.alert("Folder access","Unable to connect this folder. Please try again."); }
    finally{ setBusy(false); }
  }
  async function addActivity(){
    if(!activity.trim()) return;
    const item:Activity={id:id(),title:activity.trim(),category,startedAt:stamp()};
    await persist({...data,activities:[item,...data.activities]}); setActivity("");
  }
  async function togglePlan(p:Plan){ await persist({...data,plans:data.plans.map(x=>x.id===p.id?{...x,done:!x.done}:x)}); }
  async function addPlan(){
    if(!plan.trim()) return;
    await persist({...data,plans:[{id:id(),title:plan.trim(),dueAt:stamp(),done:false},...data.plans]}); setPlan("");
  }
  async function saveJournal(){ await persist({...data,journal}); Alert.alert("Saved","Your reflection has been saved."); }
  async function addMemory(){
    if(!folder){ Alert.alert("Connect a folder first","Choose your MYDAY folder in Settings before saving memories."); return; }
    const permission=await ImagePicker.requestMediaLibraryPermissionsAsync();
    if(!permission.granted){ Alert.alert("Permission needed","Allow photo access to attach a memory."); return; }
    const picked=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],quality:0.75});
    if(picked.canceled) return;
    const asset=picked.assets[0];
    try{
      const base64=await FileSystem.readAsStringAsync(asset.uri,{encoding:FileSystem.EncodingType.Base64});
      const photoUri=await FileSystem.StorageAccessFramework.createFileAsync(folder,"memory-"+Date.now()+".jpg","image/jpeg");
      await FileSystem.writeAsStringAsync(photoUri,base64,{encoding:FileSystem.EncodingType.Base64});
      const mem:Memory={id:id(),title:memoryTitle.trim()||"A moment from my day",note:"",createdAt:stamp(),imageUri:photoUri};
      await persist({...data,memories:[mem,...data.memories]}); setMemoryTitle("");
      Alert.alert("Memory saved","Photo and memory record saved to your MYDAY folder.");
    }catch{ Alert.alert("Photo save failed","Could not copy the photo to your selected folder."); }
  }
  async function capturePlace(){
    const permission=await Location.requestForegroundPermissionsAsync();
    if(permission.status!=="granted"){ Alert.alert("Location permission","Allow location access when using MYDAY to record a place."); return; }
    try{
      const loc=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced});
      const places=await Location.reverseGeocodeAsync(loc.coords);
      const place=places[0]?[places[0].name,places[0].city,places[0].region].filter(Boolean).join(", "):"Saved location";
      const item:Activity={id:id(),title:"Visited: "+place,category:"Location",startedAt:stamp(),latitude:loc.coords.latitude,longitude:loc.coords.longitude};
      await persist({...data,activities:[item,...data.activities]});
      Alert.alert("Place recorded",place);
    }catch{ Alert.alert("Location unavailable","Please try again outdoors or check location settings."); }
  }
  async function endActivity(item:Activity){
    await persist({...data,activities:data.activities.map(a=>a.id===item.id?{...a,endedAt:stamp()}:a)});
    setActiveId(undefined);
  }
  const completed=data.plans.filter(p=>p.done).length;
  const score=data.plans.length?Math.round(completed/data.plans.length*100):0;
  const active=data.activities.find(a=>a.id===activeId);
  const duration=(a:Activity)=>{const end=a.endedAt?new Date(a.endedAt).getTime():Date.now();const mins=Math.max(0,Math.floor((end-new Date(a.startedAt).getTime())/60000));return mins<60?mins+" min":Math.floor(mins/60)+"h "+mins%60+"m";};

  const Card=({children}:{children:React.ReactNode})=><View style={s.card}>{children}</View>;
  const Btn=({label,onPress,secondary=false}:{label:string;onPress:()=>void;secondary?:boolean})=><TouchableOpacity onPress={onPress} style={[s.btn,secondary&&s.btnSecondary]}><Text style={s.btnText}>{label}</Text></TouchableOpacity>;
  const Field=({value,onChangeText,placeholder}:{value:string;onChangeText:(v:string)=>void;placeholder:string})=><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={C.muted} style={s.input}/>;

  return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content" backgroundColor={C.bg}/>
    <View style={s.header}><View><Text style={s.brand}>MYDAY</Text><Text style={s.muted}>Your Personal Life OS</Text></View><Text style={s.date}>{dateLabel()}</Text></View>
    <View style={s.tabs}>{(["Today","Timeline","Planner","Memories"] as const).map(t=><TouchableOpacity key={t} onPress={()=>setTab(t)} style={[s.tab,tab===t&&s.tabActive]}><Text style={[s.tabText,tab===t&&{color:C.green}]}>{t}</Text></TouchableOpacity>)}</View>
    <ScrollView contentContainerStyle={s.content}>
      {tab==="Today"&&<><Card><Text style={s.eyebrow}>TODAY'S LIFE SCORE</Text><Text style={s.score}>{score}<Text style={s.scoreSmall}> / 100</Text></Text><Text style={s.muted}>{completed} of {data.plans.length} planned tasks completed</Text><View style={s.track}><View style={[s.fill,{width:score+"%"}]}/></View><View style={s.metrics}><Text style={s.metric}>{data.activities.length}{"\n"}<Text style={s.muted}>Life logs</Text></Text><Text style={s.metric}>{data.memories.length}{"\n"}<Text style={s.muted}>Memories</Text></Text><Text style={s.metric}>{data.plans.length}{"\n"}<Text style={s.muted}>Plans</Text></Text></View></Card>
      <Card><Text style={s.heading}>Quick activity log</Text><Field value={activity} onChangeText={setActivity} placeholder="What are you doing now?"/><View style={s.chips}>{["Personal","Work","Health","Learning","Travel"].map(c=><TouchableOpacity key={c} onPress={()=>setCategory(c)} style={[s.chip,category===c&&s.chipActive]}><Text style={s.chipText}>{c}</Text></TouchableOpacity>)}</View><Btn label="＋ Save activity with timestamp" onPress={addActivity}/><View style={{height:10}}/><Btn label="⌖ Record my current place" onPress={capturePlace} secondary/></Card>
      <Card><Text style={s.heading}>Today's plan</Text>{data.plans.slice(0,5).map(p=><TouchableOpacity key={p.id} onPress={()=>togglePlan(p)} style={s.listRow}><Text style={{color:p.done?C.green:C.text,fontSize:16}}>{p.done?"☑":"◯"}  {p.title}</Text></TouchableOpacity>)}{data.plans.length===0&&<Text style={s.muted}>No plans yet. Add your first task in Planner.</Text>}</Card>
      <Card><Text style={s.heading}>Daily reflection</Text><Field value={journal} onChangeText={setJournal} placeholder="What happened today? What did you learn?"/><Btn label="Save reflection" onPress={saveJournal} secondary/></Card></>}
      {tab==="Timeline"&&<><Text style={s.heading}>Life timeline</Text><Text style={s.muted}>Every activity is saved with its exact date and time.</Text>{data.activities.map(a=><Card key={a.id}><View style={s.rowBetween}><Text style={s.heading}>{a.title}</Text><Text style={s.muted}>{new Date(a.startedAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</Text></View><Text style={s.muted}>{a.category} · {new Date(a.startedAt).toLocaleDateString()} · {duration(a)}</Text>{a.latitude!==undefined&&<Text style={s.muted}>GPS: {a.latitude.toFixed(5)}, {a.longitude?.toFixed(5)}</Text>}{!a.endedAt&&a.category!=="Location"&&<Btn label="End activity" onPress={()=>endActivity(a)} secondary/>}</Card>)}</>}
      {tab==="Planner"&&<><Card><Text style={s.heading}>Plan something</Text><Field value={plan} onChangeText={setPlan} placeholder="What should I do next?"/><Btn label="＋ Add to planner" onPress={addPlan}/></Card>{data.plans.map(p=><Card key={p.id}><TouchableOpacity onPress={()=>togglePlan(p)}><Text style={s.heading}>{p.done?"☑":"◯"}  {p.title}</Text><Text style={s.muted}>{p.done?"Completed":"Pending"} · Added {new Date(p.dueAt).toLocaleString()}</Text></TouchableOpacity></Card>)}</>}
      {tab==="Memories"&&<><Card><Text style={s.heading}>Save a photo memory</Text><Field value={memoryTitle} onChangeText={setMemoryTitle} placeholder="Give this moment a title"/><Btn label="＋ Choose photo and save to folder" onPress={addMemory}/></Card>{data.memories.map(m=><Card key={m.id}>{m.imageUri&&<Image source={{uri:m.imageUri}} style={s.photo}/>}<Text style={s.heading}>{m.title}</Text><Text style={s.muted}>{new Date(m.createdAt).toLocaleString()}</Text></Card>)}</>}
      <Card><Text style={s.heading}>MYDAY data folder</Text><Text style={s.muted}>{folder?"Connected. Your records are written to this folder.":"No folder connected yet. Connect a folder to enable persistent life logs and photo storage."}</Text><Btn label={folder?"Reconnect / Change folder":"Choose MYDAY folder"} onPress={chooseFolder} secondary/></Card>
    </ScrollView>
    <View style={s.footer}><Text style={s.footerText}>MYDAY · Your life, one timeline</Text></View>
  </SafeAreaView>;
}

const s=StyleSheet.create({
 safe:{flex:1,backgroundColor:C.bg},header:{paddingHorizontal:18,paddingTop:12,paddingBottom:14,flexDirection:"row",justifyContent:"space-between",alignItems:"center"},brand:{fontSize:25,fontWeight:"900",letterSpacing:3,color:C.text},muted:{color:C.muted,fontSize:12,marginTop:3},date:{color:C.muted,fontSize:12},tabs:{flexDirection:"row",paddingHorizontal:12,gap:6,borderBottomWidth:1,borderColor:C.line},tab:{flex:1,paddingVertical:12,alignItems:"center"},tabActive:{borderBottomWidth:2,borderColor:C.green},tabText:{color:C.muted,fontSize:12,fontWeight:"700"},content:{padding:14,gap:12,paddingBottom:30},card:{backgroundColor:C.panel,borderRadius:17,borderWidth:1,borderColor:C.line,padding:16,gap:10},eyebrow:{color:C.green,fontSize:10,fontWeight:"900",letterSpacing:2},score:{fontSize:46,fontWeight:"900",color:C.text},scoreSmall:{fontSize:17,color:C.muted,fontWeight:"500"},track:{height:8,backgroundColor:C.line,borderRadius:20,overflow:"hidden"},fill:{height:8,backgroundColor:C.green},metrics:{flexDirection:"row",justifyContent:"space-around",marginTop:12},metric:{color:C.text,fontSize:19,fontWeight:"800",textAlign:"center"},heading:{color:C.text,fontWeight:"800",fontSize:16},input:{backgroundColor:C.bg,borderColor:C.line,borderWidth:1,borderRadius:11,padding:12,color:C.text,minHeight:46},btn:{backgroundColor:C.green,padding:13,borderRadius:11,alignItems:"center"},btnSecondary:{backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},btnText:{color:C.text,fontWeight:"800",fontSize:13},chips:{flexDirection:"row",flexWrap:"wrap",gap:7},chip:{paddingHorizontal:10,paddingVertical:7,borderRadius:20,backgroundColor:C.panel2},chipActive:{backgroundColor:"#164b3b"},chipText:{color:C.text,fontSize:11},listRow:{paddingVertical:9,borderBottomWidth:1,borderColor:C.line},rowBetween:{flexDirection:"row",justifyContent:"space-between",gap:8},photo:{width:"100%",height:220,borderRadius:12,backgroundColor:C.panel2},footer:{padding:9,alignItems:"center",borderTopWidth:1,borderColor:C.line},footerText:{color:C.muted,fontSize:10}
});
