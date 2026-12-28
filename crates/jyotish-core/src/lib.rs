#![forbid(unsafe_code)]

pub mod contracts;
pub mod ephemeris;

use wasm_bindgen::prelude::{wasm_bindgen, JsValue};

/// Returns the bootstrap readiness sentinel for the Tara Yantra WASM core.
#[wasm_bindgen]
pub fn ready() -> String {
    "tara-yantra-core-ready".to_string()
}

/// Computes a sidereal Moshier-only Vedic chart from a serialized `ChartInput` JS value.
#[wasm_bindgen]
pub fn compute_chart(input: JsValue) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartInput = serde_wasm_bindgen::from_value(input)
        .map_err(|err| domain_err_js(contracts::DomainErrorCode::SerializationError, err.to_string()))?;
    let output = ephemeris::compute_chart(&parsed)
        .map_err(|err| serde_wasm_bindgen::to_value(&err).unwrap_or_else(|e| JsValue::from_str(&e.to_string())))?;
    serde_wasm_bindgen::to_value(&output)
        .map_err(|err| domain_err_js(contracts::DomainErrorCode::SerializationError, err.to_string()))
}

fn domain_err_js(code: contracts::DomainErrorCode, message: String) -> JsValue {
    let err = contracts::DomainError {
        code,
        message,
        field: None,
    };
    serde_wasm_bindgen::to_value(&err).unwrap_or_else(|e| JsValue::from_str(&e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::contracts::{
        Ayanamsha, FamilyImpactEdge, HouseSystem, ImmediateRelation, Language, NodeMode,
    };
    use super::ready;
    use serde::de::value::{BorrowedStrDeserializer, Error as DeError};
    use serde::ser::{Impossible, Serialize, SerializeStruct, Serializer};
    use serde::Deserialize;
    use std::fmt;

    #[derive(Debug)]
    struct VariantErr(String);

    impl fmt::Display for VariantErr {
        fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
            f.write_str(&self.0)
        }
    }

    impl std::error::Error for VariantErr {}

    impl serde::ser::Error for VariantErr {
        fn custom<T: fmt::Display>(msg: T) -> Self {
            Self(msg.to_string())
        }
    }

    /// Minimal pure-`serde` serializer that captures unit-variant names verbatim.
    struct UnitVariantCapture;

    impl Serializer for UnitVariantCapture {
        type Ok = String;
        type Error = VariantErr;
        type SerializeSeq = Impossible<String, VariantErr>;
        type SerializeTuple = Impossible<String, VariantErr>;
        type SerializeTupleStruct = Impossible<String, VariantErr>;
        type SerializeTupleVariant = Impossible<String, VariantErr>;
        type SerializeMap = Impossible<String, VariantErr>;
        type SerializeStruct = Impossible<String, VariantErr>;
        type SerializeStructVariant = Impossible<String, VariantErr>;

        fn serialize_bool(self, _: bool) -> Result<String, VariantErr> { Err(VariantErr("bool".into())) }
        fn serialize_i8(self, _: i8) -> Result<String, VariantErr> { Err(VariantErr("i8".into())) }
        fn serialize_i16(self, _: i16) -> Result<String, VariantErr> { Err(VariantErr("i16".into())) }
        fn serialize_i32(self, _: i32) -> Result<String, VariantErr> { Err(VariantErr("i32".into())) }
        fn serialize_i64(self, _: i64) -> Result<String, VariantErr> { Err(VariantErr("i64".into())) }
        fn serialize_u8(self, _: u8) -> Result<String, VariantErr> { Err(VariantErr("u8".into())) }
        fn serialize_u16(self, _: u16) -> Result<String, VariantErr> { Err(VariantErr("u16".into())) }
        fn serialize_u32(self, _: u32) -> Result<String, VariantErr> { Err(VariantErr("u32".into())) }
        fn serialize_u64(self, _: u64) -> Result<String, VariantErr> { Err(VariantErr("u64".into())) }
        fn serialize_f32(self, _: f32) -> Result<String, VariantErr> { Err(VariantErr("f32".into())) }
        fn serialize_f64(self, _: f64) -> Result<String, VariantErr> { Err(VariantErr("f64".into())) }
        fn serialize_char(self, _: char) -> Result<String, VariantErr> { Err(VariantErr("char".into())) }
        fn serialize_str(self, v: &str) -> Result<String, VariantErr> { Ok(v.to_string()) }
        fn serialize_bytes(self, _: &[u8]) -> Result<String, VariantErr> { Err(VariantErr("bytes".into())) }
        fn serialize_none(self) -> Result<String, VariantErr> { Err(VariantErr("none".into())) }
        fn serialize_some<T: ?Sized + Serialize>(self, _: &T) -> Result<String, VariantErr> { Err(VariantErr("some".into())) }
        fn serialize_unit(self) -> Result<String, VariantErr> { Err(VariantErr("unit".into())) }
        fn serialize_unit_struct(self, _: &'static str) -> Result<String, VariantErr> { Err(VariantErr("unit_struct".into())) }
        fn serialize_unit_variant(self, _: &'static str, _: u32, variant: &'static str) -> Result<String, VariantErr> {
            Ok(variant.to_string())
        }
        fn serialize_newtype_struct<T: ?Sized + Serialize>(self, _: &'static str, _: &T) -> Result<String, VariantErr> { Err(VariantErr("newtype_struct".into())) }
        fn serialize_newtype_variant<T: ?Sized + Serialize>(self, _: &'static str, _: u32, _: &'static str, _: &T) -> Result<String, VariantErr> { Err(VariantErr("newtype_variant".into())) }
        fn serialize_seq(self, _: Option<usize>) -> Result<Self::SerializeSeq, VariantErr> { Err(VariantErr("seq".into())) }
        fn serialize_tuple(self, _: usize) -> Result<Self::SerializeTuple, VariantErr> { Err(VariantErr("tuple".into())) }
        fn serialize_tuple_struct(self, _: &'static str, _: usize) -> Result<Self::SerializeTupleStruct, VariantErr> { Err(VariantErr("tuple_struct".into())) }
        fn serialize_tuple_variant(self, _: &'static str, _: u32, _: &'static str, _: usize) -> Result<Self::SerializeTupleVariant, VariantErr> { Err(VariantErr("tuple_variant".into())) }
        fn serialize_map(self, _: Option<usize>) -> Result<Self::SerializeMap, VariantErr> { Err(VariantErr("map".into())) }
        fn serialize_struct(self, _: &'static str, _: usize) -> Result<Self::SerializeStruct, VariantErr> { Err(VariantErr("struct".into())) }
        fn serialize_struct_variant(self, _: &'static str, _: u32, _: &'static str, _: usize) -> Result<Self::SerializeStructVariant, VariantErr> { Err(VariantErr("struct_variant".into())) }
    }

    /// Minimal pure-`serde` serializer that captures struct field keys to verify `camelCase`.
    struct StructKeyCapture(Vec<&'static str>);

    impl SerializeStruct for StructKeyCapture {
        type Ok = Vec<&'static str>;
        type Error = VariantErr;

        fn serialize_field<T: ?Sized + Serialize>(&mut self, key: &'static str, _: &T) -> Result<(), VariantErr> {
            self.0.push(key);
            Ok(())
        }

        fn end(self) -> Result<Vec<&'static str>, VariantErr> {
            Ok(self.0)
        }
    }

    struct FieldNameSerializer;

    impl Serializer for FieldNameSerializer {
        type Ok = Vec<&'static str>;
        type Error = VariantErr;
        type SerializeSeq = Impossible<Self::Ok, VariantErr>;
        type SerializeTuple = Impossible<Self::Ok, VariantErr>;
        type SerializeTupleStruct = Impossible<Self::Ok, VariantErr>;
        type SerializeTupleVariant = Impossible<Self::Ok, VariantErr>;
        type SerializeMap = Impossible<Self::Ok, VariantErr>;
        type SerializeStruct = StructKeyCapture;
        type SerializeStructVariant = Impossible<Self::Ok, VariantErr>;

        fn serialize_bool(self, _: bool) -> Result<Self::Ok, VariantErr> { Err(VariantErr("bool".into())) }
        fn serialize_i8(self, _: i8) -> Result<Self::Ok, VariantErr> { Err(VariantErr("i8".into())) }
        fn serialize_i16(self, _: i16) -> Result<Self::Ok, VariantErr> { Err(VariantErr("i16".into())) }
        fn serialize_i32(self, _: i32) -> Result<Self::Ok, VariantErr> { Err(VariantErr("i32".into())) }
        fn serialize_i64(self, _: i64) -> Result<Self::Ok, VariantErr> { Err(VariantErr("i64".into())) }
        fn serialize_u8(self, _: u8) -> Result<Self::Ok, VariantErr> { Err(VariantErr("u8".into())) }
        fn serialize_u16(self, _: u16) -> Result<Self::Ok, VariantErr> { Err(VariantErr("u16".into())) }
        fn serialize_u32(self, _: u32) -> Result<Self::Ok, VariantErr> { Err(VariantErr("u32".into())) }
        fn serialize_u64(self, _: u64) -> Result<Self::Ok, VariantErr> { Err(VariantErr("u64".into())) }
        fn serialize_f32(self, _: f32) -> Result<Self::Ok, VariantErr> { Err(VariantErr("f32".into())) }
        fn serialize_f64(self, _: f64) -> Result<Self::Ok, VariantErr> { Err(VariantErr("f64".into())) }
        fn serialize_char(self, _: char) -> Result<Self::Ok, VariantErr> { Err(VariantErr("char".into())) }
        fn serialize_str(self, _: &str) -> Result<Self::Ok, VariantErr> { Err(VariantErr("str".into())) }
        fn serialize_bytes(self, _: &[u8]) -> Result<Self::Ok, VariantErr> { Err(VariantErr("bytes".into())) }
        fn serialize_none(self) -> Result<Self::Ok, VariantErr> { Err(VariantErr("none".into())) }
        fn serialize_some<T: ?Sized + Serialize>(self, _: &T) -> Result<Self::Ok, VariantErr> { Err(VariantErr("some".into())) }
        fn serialize_unit(self) -> Result<Self::Ok, VariantErr> { Err(VariantErr("unit".into())) }
        fn serialize_unit_struct(self, _: &'static str) -> Result<Self::Ok, VariantErr> { Err(VariantErr("unit_struct".into())) }
        fn serialize_unit_variant(self, _: &'static str, _: u32, _: &'static str) -> Result<Self::Ok, VariantErr> { Err(VariantErr("unit_variant".into())) }
        fn serialize_newtype_struct<T: ?Sized + Serialize>(self, _: &'static str, _: &T) -> Result<Self::Ok, VariantErr> { Err(VariantErr("newtype_struct".into())) }
        fn serialize_newtype_variant<T: ?Sized + Serialize>(self, _: &'static str, _: u32, _: &'static str, _: &T) -> Result<Self::Ok, VariantErr> { Err(VariantErr("newtype_variant".into())) }
        fn serialize_seq(self, _: Option<usize>) -> Result<Self::SerializeSeq, VariantErr> { Err(VariantErr("seq".into())) }
        fn serialize_tuple(self, _: usize) -> Result<Self::SerializeTuple, VariantErr> { Err(VariantErr("tuple".into())) }
        fn serialize_tuple_struct(self, _: &'static str, _: usize) -> Result<Self::SerializeTupleStruct, VariantErr> { Err(VariantErr("tuple_struct".into())) }
        fn serialize_tuple_variant(self, _: &'static str, _: u32, _: &'static str, _: usize) -> Result<Self::SerializeTupleVariant, VariantErr> { Err(VariantErr("tuple_variant".into())) }
        fn serialize_map(self, _: Option<usize>) -> Result<Self::SerializeMap, VariantErr> { Err(VariantErr("map".into())) }
        fn serialize_struct(self, _: &'static str, _: usize) -> Result<Self::SerializeStruct, VariantErr> { Ok(StructKeyCapture(Vec::new())) }
        fn serialize_struct_variant(self, _: &'static str, _: u32, _: &'static str, _: usize) -> Result<Self::SerializeStructVariant, VariantErr> { Err(VariantErr("struct_variant".into())) }
    }

    fn roundtrip_enum<T>(value: T, expected: &str)
    where
        T: Serialize + for<'de> Deserialize<'de> + PartialEq + fmt::Debug,
    {
        let encoded = value.serialize(UnitVariantCapture).expect("serialize variant");
        assert_eq!(encoded, expected);
        let de: BorrowedStrDeserializer<'_, DeError> = BorrowedStrDeserializer::new(&encoded);
        let decoded = T::deserialize(de).expect("deserialize variant");
        assert_eq!(decoded, value);
    }

    #[test]
    fn ready_returns_bootstrap_sentinel() {
        assert_eq!(ready(), "tara-yantra-core-ready");
    }

    #[test]
    fn immediate_relation_roundtrips_all_five_variants() {
        roundtrip_enum(ImmediateRelation::Father, "Father");
        roundtrip_enum(ImmediateRelation::Mother, "Mother");
        roundtrip_enum(ImmediateRelation::Son, "Son");
        roundtrip_enum(ImmediateRelation::Daughter, "Daughter");
        roundtrip_enum(ImmediateRelation::Wife, "Wife");
    }

    #[test]
    fn core_enums_roundtrip_wire_names() {
        roundtrip_enum(Ayanamsha::Lahiri, "Lahiri");
        roundtrip_enum(Ayanamsha::Kp, "Kp");
        roundtrip_enum(Ayanamsha::Raman, "Raman");
        roundtrip_enum(NodeMode::MeanNode, "MeanNode");
        roundtrip_enum(NodeMode::TrueNode, "TrueNode");
        roundtrip_enum(HouseSystem::WholeSign, "WholeSign");
        roundtrip_enum(HouseSystem::Sripati, "Sripati");
        roundtrip_enum(HouseSystem::Placidus, "Placidus");
        roundtrip_enum(Language::En, "en");
        roundtrip_enum(Language::Kn, "kn");
        roundtrip_enum(Language::Hi, "hi");
    }

    #[test]
    fn family_impact_edge_emits_camel_case_keys_and_omits_none() {
        let edge = FamilyImpactEdge {
            edge_id: "e1".into(),
            from_id: "c1".into(),
            to_id: "c2".into(),
            relation: ImmediateRelation::Wife,
            alternate_note: None,
            shared_axis_note: Some("7th-house link".into()),
        };
        let keys = edge.serialize(FieldNameSerializer).expect("serialize keys");
        assert_eq!(keys, vec!["edgeId", "fromId", "toId", "relation", "sharedAxisNote"]);
    }
}
